import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { adminAuth } from './server/firebase-admin.js';
import {getPublicShopCatalog} from './server/downshop-api.js';
import {renderShopHtml,shopPath,validActivity} from './server/downshop-seo.js';
import { identityContext, verifyIdentity, sharedPublicImage, invalidateSharedPublicProjects } from './server/shared-content.js';
import { relatedArticleLinks } from './src/lib/public-discovery.js';
import { escapeHtml, scriptJson, stripMetadata, articleBody } from './server/seo.js';
import { db, HubImage, BlogProject, BlogContent, AgentJob, ChatMessage, AgentThread, ReviewResult, BlogSection, isPublished } from './server/db.js';
import { recommendPlan, generateBlog, reviewBlog, rewriteBlog, interpretAgentRequest, analyzeOperations } from './server/gemini.js';
import {geminiStatus} from './server/gemini-routing.js';
import { isGeminiError } from './server/gemini-errors.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const siteId = process.env.APP_SITE_ID || 'hub2';
const siteName = '다운나라 스토어';

// Keep the public web address and its sitemap on one canonical host.
app.use((req: Request, res: Response, next: NextFunction) => {
  if (['GET', 'HEAD'].includes(req.method) && ['www.downnara.store', 'hubstudio2.vercel.app'].includes((req.headers.host || '').toLowerCase()) && !req.path.startsWith('/api/')) {
    return res.redirect(308, `https://downnara.store${req.url}`);
  }
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// The client sends an ID token; never trust a UID or a preview identity as authentication.
function getVerifiedUser(req: Request) { return (req as any).verifiedUser; }

app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
  const publicRead = req.method === 'GET' && (
    req.path === '/config-status' || req.path === '/health' || req.path === '/downshop/products' ||
    req.path.startsWith('/images') || req.path.startsWith('/blog/public') ||
    (req.path === '/projects' && req.query.status === 'published')
  );
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (publicRead || (req.method==='POST' && /^\/downshop\/activity\/[a-zA-Z0-9_-]{1,80}\/(view|click)$/.test(req.path))) return next();
  if (!token) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '로그인이 필요합니다.' } });
  try {
    const user = process.env.FIREBASE_AUTH_EMULATOR_HOST ? await adminAuth().verifyIdToken(token) : await verifyIdentity(token);
    if(req.path.startsWith("/agent/")&&user.email?.toLowerCase()!=="cyber924@naver.com")return res.status(403).json({error:{code:"FORBIDDEN",message:"관리자만 마일로를 사용할 수 있습니다."}});
    (req as any).verifiedUser = { uid: user.uid, email: user.email, name: user.name };
    identityContext.run({ uid: user.uid, token }, () => next());
  } catch (error: any) {
    const status = error.status === 503 ? 503 : 401;
    res.status(status).json({ error: { code: status === 503 ? 'CONFIGURATION_REQUIRED' : 'UNAUTHENTICATED', message: status === 503 ? error.message : '로그인이 만료되었거나 유효하지 않습니다.' } });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true, siteId }));
app.get('/api/downshop/products', async (_req, res) => {try {res.set('Cache-Control','no-store').json(await getPublicShopCatalog())} catch {res.status(503).json({error:'상품 정보를 불러오지 못했습니다.'})}});
// Anonymous aggregate event telemetry; no identity, device or search terms are recorded.
app.post('/api/downshop/activity/:id/:type', (req,res)=>{
 const {id,type}=req.params;const seller=req.body?.seller;
 if(!validActivity(id,type,seller)||req.headers['sec-fetch-site']==='cross-site')return res.status(400).json({error:'잘못된 상품 이벤트'});
 console.info('DOWN_SHOP_ACTIVITY',JSON.stringify({id,type,day:new Date().toISOString().slice(0,10)}));
 res.set('Cache-Control','no-store').status(204).end();
});


// Express 4 does not automatically forward rejected async handlers.
for (const method of ['get', 'post', 'patch', 'delete'] as const) {
  const register = app[method].bind(app);
  (app as any)[method] = (route: string, handler: any) => {
    if (!handler) return register(route);
    return register(route, (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve().then(() => handler(req, res, next)).catch(next);
  });
  };
}

// 1. API - Config Status
app.get('/api/config-status', async (req: Request, res: Response) => {
  const isGeminiConfigured = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'YOUR_GEMINI_API_KEY';
  res.json({
    configured: isGeminiConfigured,
    ...geminiStatus(),
    storageMode: 'firebase-client',
    serverStorageCredentialsRequired: false,
    geminiModel: process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite',
    siteId,
    siteName,
    imageHubReachable: true,
    capabilities: ['MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API'],
  });
});

// 2. API - Get Images Metadata
app.get('/api/images', async (req: Request, res: Response) => {
  const limit = parseInt(req.query.limit as string) || 120;
  const cursor = req.query.cursor as string; // Image id to start after
  const tag = req.query.tag as string;
  const category = req.query.category as string;

  let filtered = db.getImages().filter(img => img.visibility === 'public');

  if (tag) {
    filtered = filtered.filter(img => img.tags.includes(tag));
  }
  if (category) {
    filtered = filtered.filter(img => img.category === category);
  }

  let startIndex = 0;
  if (cursor) {
    const idx = filtered.findIndex(img => img.id === cursor);
    if (idx >= 0) {
      startIndex = idx + 1;
    }
  }

  const paginated = filtered.slice(startIndex, startIndex + limit);
  const nextCursor = paginated.length === limit ? paginated[paginated.length - 1].id : undefined;

  res.json({
    items: paginated,
    nextCursor,
  });
});

// 3. API - Get Image Detail
app.get('/api/images/:id', async (req: Request, res: Response) => {
  const img = await sharedPublicImage(req.params.id);
  if (!img || img.visibility !== 'public') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Image not found' } });
  }
  res.json(img);
});

// 4. API - Public Image HTTP Response
app.get('/api/images/:id/public', async (req: Request, res: Response) => {
  const img = await sharedPublicImage(req.params.id);
  if (!img || img.visibility !== 'public') {
    return res.status(404).end();
  }

  if (img.thumbnailUrl.startsWith('data:')) {
    const match = img.thumbnailUrl.match(/^data:(image\/(?:webp|png|jpeg|gif));base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) return res.status(404).end();
    return res.type(match[1]).set('Cache-Control', 'public, max-age=3600').send(Buffer.from(match[2], 'base64'));
  }
  if (img.thumbnailUrl.startsWith('/images/')) {
    const root = path.resolve('./public/images');
    const localImgPath = path.resolve('./public', '.' + img.thumbnailUrl);
    if (!localImgPath.startsWith(root + path.sep) || !fs.existsSync(localImgPath)) return res.status(404).end();
    return res.set('Cache-Control', 'public, max-age=3600').sendFile(localImgPath);
  }
  if (/^https:\/\//i.test(img.thumbnailUrl)) return res.redirect(302, img.thumbnailUrl);
  return res.status(404).end();
});

// 5. API - Recommended Plan
app.post('/api/editorial-plan', async (req: Request, res: Response) => {
  try {
    const user = getVerifiedUser(req);
    const { imageIds, topic } = req.body;
    if (!topic) {
      return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Topic is required' } });
    }

    const available = Array.isArray(req.body.images) ? req.body.images : db.getImages();
    const selectedImages = available.filter((image: HubImage) => (imageIds || []).includes(image.id));
    const plan = await recommendPlan(topic, selectedImages);
    res.json(plan);
  } catch (err: any) {
    res.status(isGeminiError(err) ? err.status : 500).json({ error: { code: isGeminiError(err) ? err.code : 'SERVER_ERROR', message: isGeminiError(err) ? err.message : 'AI 요청 처리에 실패했습니다.' } });
  }
});

// 6. API - Generate Blog and Create Project Draft
app.post('/api/blog/generate', async (req: Request, res: Response) => {
  try {
    const user = getVerifiedUser(req);
    const { topic, tone, audience, keyword, imageIds, images: clientImages } = req.body;

    if (!topic) {
      return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Topic is required' } });
    }

    // Attempt to use client-provided images first, falling back to local database lookups
    let selectedImages = clientImages || [];
    if (selectedImages.length === 0 && imageIds) {
      selectedImages = (imageIds || []).map((id: string) => db.getImageById(id)).filter(Boolean);
    }

    const blogContent = await generateBlog(topic, { tone: tone || '감성적인 매거진 톤', audience: audience || '2030 여행자', keyword: keyword || topic }, selectedImages as HubImage[],String(user.email||'').toLowerCase()==='cyber924@naver.com'&&selectedImages.every((x:HubImage)=>x.visibility==='public'));

    const projectId = 'proj_' + Math.random().toString(36).substring(2, 11);
    const project: BlogProject = {
      schemaVersion: 1,
      id: projectId,
      siteId,
      ownerId: user.uid,
      title: blogContent.title || topic,
      keyword: keyword || topic,
      tone: tone || '감성적인 매거진 톤',
      audience: audience || '2030 여행자',
      status: 'draft',
      visibility: 'private',
      selectedImageIds: imageIds || [],
      content: blogContent,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revision: 1
    };

    res.json(project);
  } catch (err: any) {
    res.status(isGeminiError(err) ? err.status : 500).json({ error: { code: isGeminiError(err) ? err.code : 'SERVER_ERROR', message: isGeminiError(err) ? err.message : 'AI 요청 처리에 실패했습니다.' } });
  }
});

// 7. API - Review Blog content and photos alignment
app.post('/api/blog/review', async (req: Request, res: Response) => {
  try {
    const user = getVerifiedUser(req);
    const { projectId, revision } = req.body;

    const proj = req.body.project as BlogProject;
    if (!proj) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Project not found' } });
    }
    if (proj.siteId !== siteId || proj.ownerId !== user.uid) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You are not the owner of this project' } });
    }
    if (revision !== undefined && proj.revision !== revision) {
      return res.status(409).json({ error: { code: 'CONFLICT', message: 'Project has been modified by another window/operation.' } });
    }

    const availableImages = Array.isArray(req.body.images) ? req.body.images : db.getImages();
    const reviewResult = await reviewBlog(proj.content, availableImages);

    proj.review = reviewResult;
    proj.updatedAt = new Date().toISOString();

    res.json(reviewResult);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: { code: 'SERVER_ERROR', message: err.message || 'Review failed' } });
  }
});

// 8. API - Replace Section Images Automatically with closest matching candidates
app.post('/api/blog/replace-images', async (req: Request, res: Response) => {
  try {
    const user = getVerifiedUser(req);
    const { projectId, targets, revision } = req.body; // targets can specify explicit sections, or auto-run using project review

    const proj = req.body.project as BlogProject;
    if (!proj) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Project not found' } });
    }
    if (proj.siteId !== siteId || proj.ownerId !== user.uid) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Forbidden' } });
    }
    if (revision !== undefined && proj.revision !== revision) {
      return res.status(409).json({ error: { code: 'CONFLICT', message: 'Conflict: Outdated project revision' } });
    }

    const availableImages = Array.isArray(req.body.images) ? req.body.images : db.getImages();
    let replacedCount = 0;

    // If targets are provided explicitly
    if (targets && Array.isArray(targets)) {
      proj.content.sections = proj.content.sections.map((sec: BlogSection) => {
        const match = targets.find(t => t.sectionId === sec.id);
        if (match) {
          sec.imageId = match.afterImageId;
          const imageObj = availableImages.find((image: HubImage) => image.id === match.afterImageId);
          if (imageObj) {
            sec.alt = imageObj.title;
            sec.caption = imageObj.analysis?.summary || imageObj.title;
          }
          replacedCount++;
        }
        return sec;
      });
    } else if (proj.review && proj.review.replacements && proj.review.replacements.length > 0) {
      // Automatic replace using calculated replacements in the latest review
      proj.content.sections = proj.content.sections.map((sec: BlogSection) => {
        const replacement = proj.review!.replacements.find(r => r.sectionId === sec.id);
        if (replacement) {
          sec.imageId = replacement.afterImageId;
          const imageObj = availableImages.find((image: HubImage) => image.id === replacement.afterImageId);
          if (imageObj) {
            sec.alt = imageObj.title;
            sec.caption = imageObj.analysis?.summary || imageObj.title;
          }
          replacedCount++;
        }
        return sec;
      });
    }

    if (replacedCount > 0) {
      proj.revision += 1;
      proj.updatedAt = new Date().toISOString();
      // The authenticated client persists the returned project.
    }

    res.json({ success: true, replacedCount, project: proj });
  } catch (err: any) {
    res.status(err.status || 500).json({ error: { code: 'SERVER_ERROR', message: err.message || 'Replacement failed' } });
  }
});

// 9. API - Get Projects List
app.get('/api/projects', async (req: Request, res: Response) => {
  const status = req.query.status as 'draft' | 'published' | undefined;

  if (status === 'published') {
    res.set('Cache-Control', 'no-store');
    invalidateSharedPublicProjects();
    const allProjects = (await db.getProjectsOnSite(siteId));
    const publishedList = allProjects.filter(isPublished);
    
    // Deduplicate by original base ID or title to prevent duplicate cloned copies from showing in the Webzine Feed!
    const seen = new Set<string>();
    const deduplicatedList: any[] = [];
    for (const p of publishedList) {
      const baseId = p.id;
      const title = p.content?.title || p.title || '';
      const key = `${baseId}-${title}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduplicatedList.push(p);
      }
    }
    
    return res.json({ items: deduplicatedList.map(publicProject) });
  }

  const user = getVerifiedUser(req);
  let list = (await db.getProjects(siteId, user.uid));

  if (status) {
    list = list.filter(p => p.status === status);
  }

  res.json({ items: list, warning: identityContext.getStore()?.archiveWarning || null });
});

// 10. API - Get Project Details
app.get('/api/projects/:id', async (req: Request, res: Response) => {
  const proj = (await db.getProjectById(req.params.id));

  if (!proj) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Project not found' } });
  }

  // Anyone can read a published project (necessary for search crawlers & guest Webzine detail view)
  if (proj.siteId === siteId && isPublished(proj)) {
    return res.json(proj);
  }

  const user = getVerifiedUser(req);
  if (proj.siteId !== siteId || proj.ownerId !== user.uid) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Forbidden' } });
  }

  res.json(proj);
});

// Update Project (Draft update)
// Private persistence is performed by the signed-in Firestore client.
app.get('/api/blog/public/:id', async (req: Request, res: Response) => {
  const project = await db.getProjectById(req.params.id);
  const art = project && isPublished(project) ? { id: project.publishedArticleId || project.id, projectId: project.id, siteId: project.siteId, content: project.content, title: project.content.title, description: project.content.description, createdAt: project.createdAt, publishedAt: (project as any).publishedAt || project.updatedAt } : null;
  if (!art || art.siteId !== siteId) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Published article not found' } });
  }
  res.json(art);
});

// List All Public Published Articles (For Magazine feed)
app.get('/api/blog/public', async (_req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  invalidateSharedPublicProjects();
  const articles = (await db.getPublishedArticles(siteId));
  
  // Deduplicate by base projectId or title to prevent duplicate copies in the bottom feed!
  const seen = new Set<string>();
  const deduplicatedList: any[] = [];
  for (const a of articles) {
    const baseProjectId = a.projectId || a.id;
    const title = a.title || '';
    const key = `${baseProjectId}-${title}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduplicatedList.push(a);
    }
  }
  
  res.json({ items: deduplicatedList });
});

// 12. API - Agent Jobs Execution & Auto Progression Pipeline
app.post('/api/agent/interpret', async (req: Request, res: Response) => {
  const user = getVerifiedUser(req);
  const project = req.body.project as BlogProject | undefined;
  if (project && (project.ownerId !== user.uid || project.siteId !== siteId)) return res.status(403).json({error:{message:'다른 계정의 원고를 사용할 수 없습니다.'}});
  const messages = Array.isArray(req.body.messages) ? req.body.messages.slice(-30) : [];
  const images = Array.isArray(req.body.images) ? req.body.images.slice(0,200) : [];
  if (!messages.length) return res.status(400).json({error:{message:'메시지가 필요합니다.'}});
  try {
    res.json(await interpretAgentRequest(messages, images, project || null));
  } catch (err: any) {
    res.status(isGeminiError(err) ? err.status : 500).json({
      error: {
        code: isGeminiError(err) ? err.code : 'SERVER_ERROR',
        message: isGeminiError(err) ? err.message : '에이전트 요청 처리에 실패했습니다.',
      },
    });
  }
});

app.post('/api/agent/analyze-operations', async (req: Request, res: Response) => {
  const question=typeof req.body.question==='string'?req.body.question.slice(0,2000):'';
  const facts=typeof req.body.facts==='string'?req.body.facts.slice(0,30000):'';
  const history=typeof req.body.history==='string'?req.body.history.slice(-3000):'';
  if(!question||!facts)return res.status(400).json({error:{message:'운영 조회 자료가 필요합니다.'}});
  // Existing Firebase middleware verifies the signed-in account; this endpoint never writes DB data.
  try{res.json(await analyzeOperations(question,facts,history));}catch(err:any){res.status(isGeminiError(err)?err.status:500).json({error:{message:'운영 AI 분석을 완료하지 못했습니다.'}});}
});

const SITE_URL = (process.env.SITE_URL || process.env.APP_URL || 'https://downnara.store').replace(/\/$/, '');
const publicProject = (p: BlogProject) => ({
  id: p.id, siteId: p.siteId, title: p.title, status: p.status,
  content: p.content, createdAt: p.createdAt, updatedAt: p.updatedAt,
  publishedAt: (p as any).publishedAt || p.updatedAt, publishedArticleId: p.publishedArticleId,
});
const articlePath = (p: BlogProject) => `/blog/${encodeURIComponent(p.publishedArticleId || p.id)}`;

async function htmlTemplate(req: Request) {
  const vite = (global as any).viteServerInstance;
  const template = fs.readFileSync(path.resolve(vite ? './index.html' : './dist/index.html'), 'utf8');
  return stripMetadata(vite ? await vite.transformIndexHtml(req.originalUrl, template) : template);
}

function imageUrl(id: string) {
  return id ? `${SITE_URL}/api/images/${encodeURIComponent(id)}/public?v=2` : undefined;
}

async function getPopulatedHtml(req: Request, res: Response, statusCode: number, project: BlogProject | null) {
  let template = await htmlTemplate(req);
  if (statusCode === 404 || !project) {
    template = template.replace(/<title>.*?<\/title>/i, '<title>글을 찾을 수 없습니다 | 다운나라 스토어</title>');
    template = template.replace('</head>', '<meta name="robots" content="noindex,follow"><script>window.__SEO_404__=true;</script></head>');
    template = template.replace(/<div id="root">\s*<\/div>/, '<div id="root"><h1>글을 찾을 수 없습니다</h1><a href="/webzine">웹진 목록</a></div>');
    return res.status(404).type('html').send(template);
  }
  const title = project.content.title || project.title;
  const description = project.content.description || siteName;
  const canonical = SITE_URL + articlePath(project);
  if (req.path !== articlePath(project)) return res.redirect(308, canonical);
  // Optional discovery links must never make the existing article unavailable.
  const related = await db.getProjectsOnSite(siteId).then(items => relatedArticleLinks(items.filter(p => p.siteId === siteId && p.visibility === 'public' && isPublished(p)), project)).catch(() => []);
  const firstImage = project.content.sections.find(section => section.imageId)?.imageId;
  const image = firstImage ? imageUrl(firstImage) : undefined;
  const publishedAt = (project as any).publishedAt || project.updatedAt || project.createdAt;
  const schema = {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: title, description,
    ...(image ? { image: [image] } : {}), datePublished: publishedAt,
    dateModified: project.updatedAt, mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    author: { '@type': 'Organization', name: siteName },
    publisher: { '@type': 'Organization', name: siteName, url: SITE_URL },
  };
  template = template.replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(title)} | ${escapeHtml(siteName)}</title>`);
  template = template.replace('</head>', `<meta name="description" content="${escapeHtml(description)}">
    <link rel="canonical" href="${escapeHtml(canonical)}">
    <meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(canonical)}">
    ${image ? `<meta property="og:image" content="${escapeHtml(image)}">` : ''}
    <meta property="article:published_time" content="${escapeHtml(publishedAt)}">
    <meta property="article:modified_time" content="${escapeHtml(project.updatedAt)}">
    <script type="application/ld+json" id="hub-studio-jsonld">${scriptJson(schema)}</script>
    <script>window.__PRE_RENDERED_PROJECT__=${scriptJson(publicProject(project))};window.__RELATED_ARTICLES__=${scriptJson({articleId:project.publishedArticleId || project.id,items:related})};window.__SEO_404__=false;</script></head>`);
  template = template.replace(/<div id="root">\s*<\/div>/, `<div id="root">${articleBody(project, imageUrl, related)}</div>`);
  res.status(200).type('html').send(template);
}

app.get('/robots.txt', (_req: Request, res: Response) => {
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/agent/\nDisallow: /api/projects\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
});

app.get('/llms.txt', async (_req: Request, res: Response) => {
 try {
  const projects=(await db.getProjectsOnSite(siteId)).filter(p=>p.siteId===siteId&&p.visibility==='public'&&isPublished(p)).slice(0,6);
  const clean=(s:unknown)=>String(s||'').replace(/[\r\n\[\]]/g,' ').replace(/\s+/g,' ').trim();
  const lines=['# 다운나라 스토어','','> 여행, 음식과 생활 이야기를 읽고 콘텐츠를 만드는 공개 웹진입니다.','','## 주요 페이지','- [서비스 소개]('+SITE_URL+'/about)','- [공개 웹진]('+SITE_URL+'/webzine)','- [다운나라샵]('+SITE_URL+'/shop)','- [사이트맵]('+SITE_URL+'/sitemap.xml)','','## 최근 공개 기사',...projects.map(p=>'- ['+clean(p.content?.title||p.title)+']('+SITE_URL+articlePath(p)+')')];
  res.set('Cache-Control','no-store').type('text/plain').send(lines.join('\n')+'\n');
 } catch {res.status(503).set('Cache-Control','no-store').type('text/plain').send('안내 정보를 일시적으로 불러올 수 없습니다.\n');}
});

app.get('/sitemap.xml', async (_req: Request, res: Response) => {
 try {
  const projects = (await db.getProjectsOnSite(siteId)).filter(project => project.siteId === siteId && project.visibility === 'public' && isPublished(project));
  const pages: string[] = [];
  const seen = new Set<string>();
  const addPage = (path: string, lastModified?: string) => {
    const url = SITE_URL + path;
    if (seen.has(url)) return;
    seen.add(url);
    const time = lastModified ? Date.parse(lastModified) : NaN;
    const lastmod = Number.isFinite(time) ? '<lastmod>'+new Date(time).toISOString()+'</lastmod>' : '';
    pages.push('<url><loc>'+escapeHtml(url)+'</loc>'+lastmod+'</url>');
  };
  for (const path of ['/', '/about', '/webzine']) addPage(path);
  for (const project of projects) addPage(articlePath(project), project.updatedAt);
  const shop=await getPublicShopCatalog();addPage('/shop');for (const product of shop.items) addPage(shopPath(product.id));
  res.set('Cache-Control', 'no-store').type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.join('')}</urlset>`);
 } catch (error) {
  console.error('Sitemap data unavailable');
  res.status(503).set('Cache-Control', 'no-store').set('Retry-After', '120').type('text/plain').send('Sitemap temporarily unavailable');
 }
});

// Server-rendered public shop pages with product-specific metadata and crawlable links.
app.get('/shop',async(req:Request,res:Response)=>{
 res.set('Cache-Control','no-store');
 const raw=req.query.product, id=typeof raw==='string'?raw:null;
 const shop=await getPublicShopCatalog();
 const rendered=renderShopHtml(await htmlTemplate(req),shop.items,id,SITE_URL);
 res.status(rendered.status).type('html').send(rendered.html);
});

// Resolve legacy category URLs only when the current public article exists.
app.get('/blog/:category/:id', async (req: Request, res: Response) => {
  const project = await db.getProjectById(req.params.id);
  if (project && project.siteId === siteId && isPublished(project)) return res.redirect(308, SITE_URL + articlePath(project));
  return getPopulatedHtml(req, res, 404, null);
});

app.get('/blog/:id', async (req: Request, res: Response) => {
  const project = await db.getProjectById(req.params.id);
  return getPopulatedHtml(req, res, project && project.siteId === siteId && isPublished(project) ? 200 : 404, project && project.siteId === siteId && isPublished(project) ? project : null);
});

// Keep the legacy list URL as a permanent redirect; individual /blog/:id pages remain indexed.
app.get('/blog', (_req: Request, res: Response) => res.redirect(308, '/webzine'));

app.get('/about', async (req: Request, res: Response) => {
  const title = '다운나라 스토어 소개 | DOWNNARA.STORE';
  const description = '여행과 생활 웹진을 읽고 마일로와 글을 만들며 공개 콘텐츠를 텍스트나 PDF로 보관하는 다운나라 스토어를 소개합니다.';
  let template = await htmlTemplate(req);
  template = template.replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  template = template.replace('</head>', `<meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${SITE_URL}/about"><meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${SITE_URL}/about"><meta property="og:image" content="${SITE_URL}/images/travel_jeju_coast.jpg"></head>`);
  let latestHtml='<p>최근 글을 일시적으로 불러올 수 없습니다.</p>';
  try {const latest=(await db.getProjectsOnSite(siteId)).filter(p=>p.siteId===siteId&&p.visibility==='public'&&isPublished(p)).slice(0,6);latestHtml=latest.length?'<ul>'+latest.map(p=>'<li><a href="'+escapeHtml(articlePath(p))+'">'+escapeHtml(p.content?.title||p.title)+'</a></li>').join('')+'</ul>':'<p>공개된 기사가 없습니다.</p>';} catch {}
  const body = `<main><nav><a href="/">다운나라 스토어</a> · <a href="/webzine">공개 웹진</a></nav><h1>다운나라 스토어: 좋은 이야기를 읽고 필요한 때 곁에 두다</h1><p>${escapeHtml(description)}</p><h2>이야기가 머무는 곳</h2><p>다운나라 스토어는 사진에서 시작된 여행과 생활의 이야기를 소개하는 웹진이자 콘텐츠 작업실입니다. 장소를 둘러보는 시선, 일상을 위한 아이디어, 음식과 생활의 정보를 글로 전합니다.</p><p>공개 웹진에서 글을 읽고 필요한 내용을 보관해 보세요. 콘텐츠를 직접 만들고 싶은 분은 주제와 이미지를 고르고 마일로의 도움을 받아 원고를 만들 수 있습니다.</p><h2>여행과 일상을 읽다</h2><p>공개 웹진에서 여행, 음식과 생활에 관한 이야기를 사진과 함께 만나보세요.</p><h2>마일로와 글을 만들다</h2><p>제작 작업실에서 주제와 이미지를 선택하고 마일로의 도움을 받아 글을 만들고 살펴본 뒤 발행할 수 있습니다.</p><h2>다운로드는 이렇게 이용하세요</h2><p>공개 글 상세 페이지에서 본문을 텍스트로 내려받거나 인쇄 화면의 PDF 저장 기능을 이용할 수 있습니다. PDF는 인쇄 화면에서 브라우저의 PDF 저장을 선택하는 방식입니다.</p><ol><li>웹진에서 읽고 싶은 콘텐츠를 선택합니다.</li><li>글을 읽고 텍스트 다운로드 또는 인쇄 메뉴를 선택합니다.</li><li>PDF가 필요하면 인쇄 대상에서 PDF 저장을 선택합니다.</li></ol><h2>콘텐츠와 이미지 이용 안내</h2><p>다운로드가 저작권의 이전이나 모든 용도의 이용 허락을 뜻하지는 않습니다. 콘텐츠를 공유하거나 상업적으로 사용하기 전에는 글과 이미지 각각의 권리와 이용 조건을 확인해 주세요.</p><p>AI가 작성한 내용은 오류가 있을 수 있으므로 중요한 정보는 원자료와 함께 확인하는 것을 권장합니다.</p><h2>자주 묻는 질문</h2><h3>다운나라 스토어는 어떤 서비스인가요?</h3><p>여행과 생활을 중심으로 사진과 글을 소개하는 공개 웹진이자, 마일로를 활용해 콘텐츠를 제작하고 발행할 수 있는 공간입니다.</p><h3>콘텐츠는 어떻게 다운로드하나요?</h3><p>웹진에서 원하는 글을 연 뒤 텍스트 다운로드를 선택하세요. PDF가 필요하면 인쇄 화면에서 브라우저의 PDF 저장을 선택할 수 있습니다.</p><h3>내려받은 글과 사진을 자유롭게 재배포해도 되나요?</h3><p>다운로드는 콘텐츠의 저작권이나 이용 허락을 대신하지 않습니다. 공유·상업적 이용·재배포 전에는 해당 글과 이미지의 권리 및 이용 조건을 확인해 주세요.</p><h3>마일로가 만든 글은 어떻게 활용하나요?</h3><p>마일로는 글의 구성과 초안을 돕습니다. 발행 전 내용과 이미지의 적합성, 사실관계 및 이용 권한을 확인해 주세요.</p><a href="/webzine">웹진 둘러보기</a><p><a href="/shop">다운나라샵 둘러보기</a></p><section><h2>최근 공개 기사</h2>${latestHtml}</section></main>`;
  template = template.replace(/<div id="root">\s*<\/div>/, `<div id="root">${body}</div>`);
  res.status(200).type('html').send(template);
});

for (const route of ['/', '/webzine']) app.get(route, async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  invalidateSharedPublicProjects();
  const projects = (await db.getProjectsOnSite(siteId)).filter(isPublished);
  const title = req.path === '/' ? `${siteName} | 라이프스타일 비주얼 매거진` : `공식 웹진 아카이브 | ${siteName}`;
  const description = req.path === '/' ? '여행과 생활 이야기를 읽고 마일로와 콘텐츠를 만들며 공개 웹진의 글을 텍스트와 PDF로 보관하는 다운나라 스토어입니다.' : '다운나라 스토어에서 발행한 여행, 음식, 생활 콘텐츠를 모아 보는 공식 웹진 아카이브입니다.';
  let template = await htmlTemplate(req);
  template = template.replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  template = template.replace('</head>', `<meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${SITE_URL + req.path}">
    <meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${SITE_URL + req.path}"><meta property="og:image" content="${SITE_URL}/images/travel_jeju_coast.jpg">
    ${req.path === '/' ? `<script type="application/ld+json">${scriptJson({"@context":"https://schema.org","@type":"WebSite",name:"다운나라 스토어",alternateName:"DOWNNARA.STORE",url:SITE_URL + "/",description})}</script>` : ''}
    <script>window.__PUBLIC_PROJECTS__=${scriptJson(projects.map(publicProject))};</script></head>`);
  const cards = projects.map(project => {
    const section = project.content.sections.find(section => section.imageId);
    const image = section?.imageId ? imageUrl(section.imageId) : undefined;
    return `<article class="bg-white rounded-2xl overflow-hidden border border-neutral-200"><a href="${articlePath(project)}">
      ${image ? `<img class="w-full aspect-video object-cover" src="${escapeHtml(image)}" alt="${escapeHtml(section?.alt || project.content.title)}" loading="lazy">` : ''}
      <div class="p-6"><h2 class="text-xl font-bold">${escapeHtml(project.content.title || project.title)}</h2><p class="mt-3 text-neutral-500">${escapeHtml(project.content.description)}</p></div></a></article>`;
  }).join('');
  const body = `<main class="max-w-7xl mx-auto px-6 py-12"><nav><a href="/">${escapeHtml(siteName)}</a> · <a href="/webzine">웹진</a> · <a href="/about">서비스 소개</a></nav><h1 class="text-3xl font-bold my-8">${escapeHtml(title)}</h1><p class="mb-8">${escapeHtml(description)}</p><section class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">${cards || '<p>발행된 글이 없습니다.</p>'}</section></main>`;
  template = template.replace(/<div id="root">\s*<\/div>/, `<div id="root">${body}</div>`);
  res.status(200).type('html').send(template);
});

app.use('/api', (_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API not found' } }));
app.use((error: any, req: Request, res: Response, _next: NextFunction) => {
  console.error('Request failed', req.path, error.code || error.message);
  const status = error.status || 503;
  if (req.path.startsWith('/api/')) return res.status(status).json({ error: { code: 'DATA_UNAVAILABLE', message: '데이터를 불러오거나 저장하지 못했습니다. 서버 설정을 확인하고 다시 시도하세요.' } });
  res.status(status).type('text/plain').send('서비스 데이터를 불러오지 못했습니다. 잠시 후 다시 시도하세요.');
});

// Dynamic mounting of Vite development server OR serving static files in production!
const isProduction = process.env.NODE_ENV === 'production' || fs.existsSync(path.resolve('./dist'));

if (!isProduction && !process.env.VERCEL) {
  console.log('Running in DEVELOPMENT mode with Vite dev middleware...');
  import('vite').then((vite) => {
    vite.createServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'custom',
    }).then((viteServer) => {
      (global as any).viteServerInstance = viteServer;
      app.use(viteServer.middlewares);

      // SPA Catch-all
      app.use('*', async (req: Request, res: Response, next: NextFunction) => {
        const url = req.originalUrl;
        try {
          let template = fs.readFileSync(path.resolve('./index.html'), 'utf-8');
          template = await viteServer.transformIndexHtml(url, template);
          res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
        } catch (e) {
          viteServer.ssrFixStacktrace(e as Error);
          next(e);
        }
      });
    });
  });
} else {
  console.log('Running in PRODUCTION mode serving compiled build assets...');
  app.use(express.static(path.resolve('./dist'), { index: false }));
  app.use('*', async (req: Request, res: Response) => {
    res.sendFile(path.resolve('./dist/index.html'));
  });
}

if (!process.env.VERCEL) app.listen(PORT, '0.0.0.0', () => {
  console.log(`Hub Studio 2 full-stack server running perfectly at http://localhost:${PORT}`);
});

export default app;



