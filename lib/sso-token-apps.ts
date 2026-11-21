// Firebase のカスタムトークン（本人としてログインできる鍵）を渡してよい学習アプリ。
// 任意のURLに渡すと、そのサイトが生徒になりすませてしまうため、許可リストで限定する。
// サーバー（/api/learning-apps/firebase-token）と画面の両方でこの判定を使う。
const ALLOWED: { host: string; pathPrefix: string }[] = [
  { host: 'epis-mintsite.github.io', pathPrefix: '/j1-vocab-test/' },
];

export function isTokenApp(appUrl: string): boolean {
  try {
    const u = new URL(appUrl);
    return u.protocol === 'https:' && ALLOWED.some(a => u.host === a.host && u.pathname.startsWith(a.pathPrefix));
  } catch {
    return false;
  }
}
