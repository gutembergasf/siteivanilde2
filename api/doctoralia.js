// Only expose the public aggregate, never individual reviews or profile HTML.
const profile = 'https://www.doctoralia.com.br/perfil/ivanilde-cavalcanti';

function aggregate(html) {
  const visible = html.replace(/&#(?:245|x[fF]5);|&otilde;/g,'õ').replace(/&nbsp;|&#160;/g,' ').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>|&nbsp;|&#160;/gi, ' ').replace(/\s+/g,' ');
  if(!/Ivanilde\s+Cavalcanti/i.test(visible)) return [];
  const match = visible.match(/\b([0-5](?:[.,]\d+)?)\s+de\s+5\s+estrelas\s*[,·-]?\s*([\d.]+)\s+opiniões/i);
  if (match) return [Number(match[1].replace(',','.')),Number(match[2].replace(/\./g,''))];
  for (const block of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data=JSON.parse(block[1]); } catch { continue; }
    for (const item of [data?.['@graph'] || data].flat()) {
      const a=item?.aggregateRating;
      if (!a || !/ivanilde.*cavalcanti/i.test(item.name || item.url || '') || Number(a.bestRating ?? 5)!==5) continue;
      return [Number(String(a.ratingValue).replace(',','.')),Number(a.reviewCount ?? a.ratingCount)];
    }
  }
  // Accessible profile text may be exposed as a label rather than a text node.
  const label=html.match(/aria-label=["']\s*([0-5](?:[.,]\d+)?)\s+de\s+5\s+estrelas\s*,?\s*([\d.]+)\s+opiniões["']/i);
  if(label) return [Number(label[1].replace(',','.')),Number(label[2].replace(/\./g,''))];
  return [];
}

module.exports = async function handler(req,res) {
  if(req.method!=='GET') return res.status(405).end();
  try {
    const response=await fetch(profile,{signal:AbortSignal.timeout(5500),redirect:'follow',headers:{Accept:'text/html','Accept-Language':'pt-BR'}});
    if(!response.ok || new URL(response.url).hostname!=='www.doctoralia.com.br') throw Error('Profile unavailable');
    const [rating,count]=aggregate(await response.text());
    if(!(rating>0 && rating<=5 && Number.isSafeInteger(count) && count>0)) throw Error('Missing aggregate');
    res.setHeader('Cache-Control','public, max-age=300, s-maxage=3600, stale-while-revalidate=600');
    return res.status(200).json({rating,count,checkedAt:new Date().toISOString(),source:'profile'});
  } catch {
    res.setHeader('Cache-Control','public, max-age=60, s-maxage=900');
    return res.status(200).json({rating:5,count:176,checkedDate:'2026-12-27',source:'manual'});
  }
};
