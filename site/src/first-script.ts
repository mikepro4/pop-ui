// The one script that runs before a page is drawn: the theme the reader chose, or else their system's, and the system's
// name, by which a key is written ("⌘" or "Ctrl"). It also takes the presses of the theme's switch (theme-switch.ts), and
// keeps the choice in the reader's own browser. It is served as a file: the site lets no script stand in the page.
//
// On a page with a stage, or a live example, it asks for what makes it live: when the reader comes near it, and the page itself has
// loaded. Until then the part stands there drawn. A reader who has asked their browser to save data has it at the first
// press or key on the stage instead.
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

const stage = `addEventListener('DOMContentLoaded',function(){
var s=document.querySelector('.doc-stage,.doc-live'),m=document.querySelector('meta[name=later]'),c=navigator.connection;
if(!s||!m)return;
function wake(){if(!m)return;m.content.split(' ').forEach(function(f){var e=document.createElement('script');e.src=f;e.async=false;document.head.appendChild(e)});m=null}
function loaded(){document.readyState==='complete'?wake():addEventListener('load',wake)}
if(c&&c.saveData)['pointerdown','keydown','focusin'].forEach(function(n){s.addEventListener(n,wake,{once:true})});
else new IntersectionObserver(function(a,o){if(a.some(function(e){return e.isIntersecting})){o.disconnect();loaded()}},{rootMargin:'300px'}).observe(s);
});`;

export const firstScript = `${theme}\n${osScript}\n${stage}\n`;
