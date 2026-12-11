"use client";
import { useEffect, useState, type ReactNode } from "react";
type Ad = { type?: string; client?: string; unit?: string; headline: string; image: string; link: string; button: string };
export default function MiloAdSlot({ slot, children }: { slot: string; children: ReactNode }) {
  const [ad, setAd] = useState<Ad | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("https://miload-ai.vercel.app/api/ad?slot=" + encodeURIComponent(slot), { signal: controller.signal })
      .then(r => r.ok && r.status !== 204 ? r.json() : null)
      .then(data => { if (!data) return;
        if (data.type === "google" && /^ca-pub-[0-9]{16}$/.test(data.client || "") && /^[0-9]{1,30}$/.test(data.unit || "")) { setAd(data); return; }
        if (typeof data.image !== "string" || !data.image.startsWith("data:image/jpeg;base64,")) return;
        try { const u = new URL(data.link); if (u.protocol !== "https:" && u.protocol !== "http:") return; setAd(data); } catch { /* retain existing ad */ } })
      .catch(() => {});
    return () => controller.abort();
  }, [slot]);
  useEffect(() => {
    if (ad?.type !== "google" || !ad.client || !ad.unit) return;
    const src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(ad.client);
    if (!document.querySelector('script[src="' + src + '"]')) {
      const script = document.createElement("script"); script.async = true; script.src = src; script.crossOrigin = "anonymous"; document.head.appendChild(script);
    }
    try { ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({}); } catch { /* keep page usable */ }
  }, [ad]);
  if (!ad) return <>{children}</>;
  if (ad.type === "google") return <div aria-label="광고"><ins className="adsbygoogle" style={{display:"block"}} data-ad-client={ad.client} data-ad-slot={ad.unit} data-ad-format="auto" data-full-width-responsive="true" /></div>;
  return <section aria-label="광고" style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:16,padding:16}}>
    <span style={{display:"block",color:"#7b817b",fontSize:10,marginBottom:8}}>광고</span>
    <a href={ad.link} target="_blank" rel="sponsored noopener noreferrer" style={{display:"block",color:"inherit",textDecoration:"none"}}>
      <img src={ad.image} alt={ad.headline || "광고 이미지"} style={{width:"100%",height:"auto",borderRadius:10,display:"block"}} />
      {ad.headline && <strong style={{display:"block",marginTop:12,fontSize:14}}>{ad.headline}</strong>}
      <span style={{display:"block",marginTop:10,fontSize:12}}>{ad.button || "자세히 보기"} ↗</span>
    </a>
  </section>;
}
