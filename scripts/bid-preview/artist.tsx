import { createRoot } from 'react-dom/client';
import { ArtistModeGame } from '@/components/artistMode/ArtistModeGame';
import '@/app/globals.css';

createRoot(document.getElementById('root')!).render(<ArtistModeGame standIns={process.env.NEXT_PUBLIC_STATIC_SITE !== '1'} />);
