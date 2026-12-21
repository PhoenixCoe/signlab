import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { loadShipped } from './engine/builtin';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
root.render(<p className="loading" role="status">Loading the sign alphabets…</p>);
loadShipped(async (file) => {
  const r = await fetch(`${import.meta.env.BASE_URL}fonts/${file}`);
  if (!r.ok) throw new Error(`Could not fetch ${file}`);
  return r.arrayBuffer();
}).then(
  () => root.render(<StrictMode><App /></StrictMode>),
  (e: Error) => root.render(<p className="loading" role="alert">The sign alphabets could not be loaded. Reload the page to try again. ({e.message})</p>),
);
