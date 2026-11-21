import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';
import { createServerSupabaseClient } from '@/lib/supabase-server';
import { isTokenApp } from '@/lib/sso-token-apps';

// ログイン中の生徒本人用に、Firebase のカスタムトークンを発行する（有効期限1時間）。
// 単語テストなど、結果を先生に送る学習アプリが、ミントサイトのID・パスワードを
// 再入力させずに本人としてログインするために使う。許可リスト外のアプリには発行しない。
export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.email) {
      return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
    }

    const { appUrl } = await req.json() as { appUrl?: string };
    if (!appUrl || !isTokenApp(appUrl)) {
      return NextResponse.json({ error: 'このアプリにはトークンを発行できません。' }, { status: 403 });
    }

    // ミントサイトのログイン形式（loginId@example.com）のアカウントだけが対象
    const email = user.email.toLowerCase();
    if (!email.endsWith('@example.com')) {
      return NextResponse.json({ error: 'ミントサイトのIDでログインしているアカウントのみ利用できます。' }, { status: 400 });
    }

    const adminAuth = getAdminAuth();
    let firebaseUid: string;
    try {
      firebaseUid = (await adminAuth.getUserByEmail(email)).uid;
    } catch (err) {
      if ((err as { code?: string })?.code === 'auth/user-not-found') {
        return NextResponse.json({ error: 'Firebaseのアカウントが見つかりません。' }, { status: 404 });
      }
      throw err;
    }

    // email を載せて、Firestore のルール（request.auth.token.email）で本人確認できるようにする
    const token = await adminAuth.createCustomToken(firebaseUid, { email });
    return NextResponse.json({ token });

  } catch (err) {
    console.error('firebase-token error:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'トークンの発行に失敗しました。' }, { status: 500 });
  }
}
