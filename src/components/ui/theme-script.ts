export const THEME_KEY = "mdp_theme";
/**
 * Inline script for <head>: applies the saved theme before first paint (no flash).
 * "system" leaves data-theme unset so prefers-color-scheme decides. data-scheme always holds the colours in use
 * ("light" or "dark"), for style rules that need to match both an explicit choice and a dark device.
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function s(){d.setAttribute("data-scheme",d.getAttribute("data-theme")||(m.matches?"dark":"light"))}try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")d.setAttribute("data-theme",t)}catch(e){}s();m.addEventListener("change",s);addEventListener("mdp-theme-change",s)})()`;
