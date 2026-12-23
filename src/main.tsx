import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import DownShop from './DownShop.tsx';
import './index.css';

if(window.location.pathname.replace(/\/$/,'')==='/shop/admin')window.location.replace('/?view=agent&panel=products');
else createRoot(document.getElementById('root')!).render(window.location.pathname === '/shop' || window.location.pathname === '/shop/' ? <DownShop /> : <App />);
