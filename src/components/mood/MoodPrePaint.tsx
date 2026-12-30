import {
  DEFAULT_GUEST_MOOD,
  MOOD_CACHE_KEY,
  MOOD_MAP,
  MOOD_VARS_CACHE_KEY,
  THEME_KEY,
  moodVars,
} from "@/lib/moods";
import { NAV_DOCK_ATTR, NAV_DOCK_KEY } from "@/lib/nav-dock";

/**
 * Repaints the reader's last mood before the first frame.
 *
 * next-themes ships an equivalent script for the light/dark class; a mood also
 * overrides the brand palette, and without this the page paints the default
 * palette and visibly snaps a frame later on every hard refresh. The variables
 * are read from the cache rather than recomputed so the mood table stays out
 * of the HTML.
 *
 * A browser with nothing stored is here for the first time: it starts on the
 * signed-out default, or a phone in dark mode would open dark and turn light.
 *
 * It also restores a collapsed sidebar, for the same reason.
 */
const script = `
(function(){try{
if(localStorage.getItem(${JSON.stringify(NAV_DOCK_KEY)}))document.documentElement.setAttribute(${JSON.stringify(NAV_DOCK_ATTR)},"");
var m=localStorage.getItem(${JSON.stringify(MOOD_CACHE_KEY)});
var v=localStorage.getItem(${JSON.stringify(MOOD_VARS_CACHE_KEY)});
var t=${JSON.stringify(THEME_KEY)};
if(!m&&!localStorage.getItem(t)){
m=${JSON.stringify(DEFAULT_GUEST_MOOD)};
v=${JSON.stringify(JSON.stringify(moodVars(DEFAULT_GUEST_MOOD)))};
localStorage.setItem(${JSON.stringify(MOOD_CACHE_KEY)},m);
localStorage.setItem(${JSON.stringify(MOOD_VARS_CACHE_KEY)},v);
localStorage.setItem(t,${JSON.stringify(MOOD_MAP[DEFAULT_GUEST_MOOD].theme)});
}
if(!m||!v)return;
var o=JSON.parse(v),e=document.documentElement;
for(var k in o)e.style.setProperty(k,o[k]);
e.setAttribute('data-mood',m);
}catch(_){}})();
`.replace(/\n/g, "");

export function MoodPrePaint() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
