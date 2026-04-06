const buildErrorResponse = (error: string, status: number, details?: string) =>
  Response.json(
    {
      ok: false,
      error,
      ...(details ? { details } : {}),
    },
    { status }
  );

export async function POST(request: Request) {
  const webhookUrl = process.env.ZOHO_FLOW_WEBHOOK_URL;

  if (!webhookUrl) {
    return buildErrorResponse('Missing ZOHO_FLOW_WEBHOOK_URL environment variable', 500);
  }

  try {
    const payload = await request.json();

    const upstreamResponse = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });

    const responseText = await upstreamResponse.text();

    if (!upstreamResponse.ok) {
      return buildErrorResponse('Zoho Flow request failed', 502, responseText || 'No response body returned');
    }

    return Response.json({
      ok: true,
      forwarded: true,
      response: responseText || 'Success',
    });
  } catch (error) {
    console.error('[API /api/checkout]', error);
    return buildErrorResponse('Invalid request payload', 400);
  }
}
