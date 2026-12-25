// The tab an address asks for, settled before the page is drawn, so that opening
// or reloading the second or third tab does not flash the first. page113.js goes on
// from here, and knows which tab holds an address that points inside one.
document.documentElement.dataset.tab=(()=>{
 const id=location.hash.slice(1);
 return id==='history'||id==='futures'?id:!id&&new URLSearchParams(location.search).has('at')?'history':'live';
})();
