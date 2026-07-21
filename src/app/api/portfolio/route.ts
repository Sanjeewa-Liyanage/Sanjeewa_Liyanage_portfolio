import { NextResponse } from 'next/server';
import { getPortfolioData, updatePortfolioData } from '@/lib/storage';

export const dynamic = 'force-dynamic';

const ADMIN_PASSKEY = process.env.ADMIN_PASSKEY || 'sudo';

// GET the current portfolio data
export async function GET() {
  const data = await getPortfolioData();
  
  if (!data) {
    return NextResponse.json({ error: 'Failed to load data' }, { status: 500 });
  }
  
  return NextResponse.json(data);
}

// PUT to update the portfolio data (Requires Authentication)
export async function PUT(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    
    if (!authHeader || authHeader !== `Bearer ${ADMIN_PASSKEY}`) {
      return NextResponse.json({ error: 'Unauthorized: Invalid Passkey' }, { status: 401 });
    }

    const body = await request.json();
    
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const success = await updatePortfolioData(body);
    
    if (!success) {
      return NextResponse.json({ error: 'Failed to save data' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'Data updated successfully' });
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
