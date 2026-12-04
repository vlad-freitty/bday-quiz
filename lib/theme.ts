export const THEME_KEY = 'bq-theme';

/** Runs before paint (inlined in <head>) so the saved theme shows without a flash. */
export const themeScript = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light')document.documentElement.dataset.theme='light'}catch(e){}`;
