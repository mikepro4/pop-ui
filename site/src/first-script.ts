// The one script that runs before a page is drawn: the theme the reader chose, or else their system's, and the system's
// name, by which a key is written ("⌘" or "Ctrl"). It also takes the presses of the theme's switch (theme-switch.ts), and
// keeps the choice in the reader's own browser. It is served as a file: the site lets no script stand in the page.
import { osScript } from '../../src/styles/os.ts';

export const THEME_KEY = 'pop-ui-theme';

const theme = `(function(){var r=document.documentElement,k='${THEME_KEY}',t;
try{t=localStorage.getItem(k)}catch(e){}
if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';
r.setAttribute('data-theme',t);
addEventListener('click',function(e){
if(!e.target.closest||!e.target.closest('.doc-theme button'))return;
t=r.getAttribute('data-theme')==='light'?'dark':'light';r.setAttribute('data-theme',t);
try{localStorage.setItem(k,t)}catch(e){}
})})();`;

export const firstScript = `${theme}\n${osScript}\n`;
