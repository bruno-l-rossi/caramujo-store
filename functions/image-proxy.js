export async function onRequest(context) {
  const url = new URL(context.request.url);
  const imageUrl = url.searchParams.get('url');
  if (!imageUrl || !imageUrl.includes('photo.yupoo.com')) {
    return new Response('Invalid URL', { status: 400 });
  }
  const response = await fetch(imageUrl, {
    headers: {
      'Referer': 'https://camisetafutbol.x.yupoo.com/',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
    }
  });
  const headers = new Headers();
  headers.set('Content-Type', response.headers.get('Content-Type') || 'image/jpeg');
  headers.set('Cache-Control', 'public, max-age=86400');
  headers.set('Access-Control-Allow-Origin', '*');
  return new Response(response.body, { status: response.status, headers });
}
