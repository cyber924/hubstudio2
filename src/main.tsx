import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import DownShop from './DownShop.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(window.location.pathname === '/shop' || window.location.pathname === '/shop/' ? <DownShop /> : <App />);
