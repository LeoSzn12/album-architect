/**
 * The album draft used to be the front page, so challenge links people have
 * already sent point there. This sends them on before anything is drawn.
 */
const FORWARD = `(function(){try{var l=window.location;if(new URLSearchParams(l.search).get('seed'))l.replace(l.pathname.replace(/\\/?$/,'/')+'album/'+l.search+l.hash)}catch(e){}})()`;

export function OldAlbumLinks() {
  return <script dangerouslySetInnerHTML={{ __html: FORWARD }} />;
}
