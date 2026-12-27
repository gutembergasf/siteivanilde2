// Only expose the public aggregate, never individual reviews or profile HTML.
const profile = 'https://www.doctoralia.com.br/perfil/ivanilde-cavalcanti';

function aggregate(html) {
  const visible = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>|&nbsp;|&#160;/gi, ' ').replace(/\s+/g,' ');
  const match = visible.match(/\b([0-5](?:[.,]\d+)?)\s+de\s+5\s+estrelas\s*,?\s*([\d.]+)\s+opiniões/i);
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
  return [];
}

module.exports = async function handler(req,res) {
  if(req.method!=='GET') return res.status(405).end();
  try {
    const response=await fetch(profile,{signal:AbortSignal.timeout(5500),redirect:'error',headers:{Accept:'text/html','Accept-Language':'pt-BR'}});
    if(!response.ok) throw Error('Profile unavailable');
    const [rating,count]=aggregate(await response.text());
    if(!(rating>0 && rating<=5 && Number.isSafeInteger(count) && count>0)) throw Error('Missing aggregate');
    res.setHeader('Cache-Control','public, max-age=300, s-maxage=3600, stale-while-revalidate=600');
    return res.status(200).json({rating,count,checkedAt:new Date().toISOString()});
  } catch {
    res.setHeader('Cache-Control','public, max-age=60, s-maxage=900');
    return res.status(200).json({unavailable:true});
  }
};
