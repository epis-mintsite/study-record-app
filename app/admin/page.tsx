'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { getUserRole } from '@/lib/db';
import Link from 'next/link';
import { LogOut, Users, Send, RefreshCw, Trophy, UserPlus, ChevronDown, ChevronUp, Loader2, Database, GraduationCap, LayoutGrid, BookOpen, Trash2 } from 'lucide-react';
import PushNotificationButton from '@/app/components/PushNotificationButton';

type UserRow = {
  id:                string;
  name:              string;
  role:              string;
  linked_student_id: string | null;
  created_at:        string;
};

const inputStyle: React.CSSProperties = {
  width: '100%', border: '1px solid #dddddd', borderRadius: '6px',
  padding: '8px 12px', fontSize: '14px', color: 'rgba(0,0,0,0.9)',
  outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
  background: '#ffffff',
};

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: '12px', fontWeight: 500,
  color: '#615d59', marginBottom: '5px',
};

export default function AdminPage() {
  const [users, setUsers]         = useState<UserRow[]>([]);
  const [loading, setLoading]     = useState(true);
  const [slackSending, setSlackSending] = useState(false);
  const [slackMsg, setSlackMsg]   = useState('');
  const [error, setError]         = useState('');

  // デモデータシード
  const [seeding, setSeeding]   = useState(false);
  // 日本時間の今月（デモデータの挿入先）
  const [currentMonth] = useState(() => new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCMonth() + 1);
  const [seedMsg, setSeedMsg]   = useState('');

  // デモアカウント作成フォーム
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [demoUserId,   setDemoUserId]   = useState('');
  const [demoPassword, setDemoPassword] = useState('');
  const [demoRole,     setDemoRole]     = useState<'student' | 'parent'>('student');
  const [demoName,     setDemoName]     = useState('');
  const [demoLinkedStudentId, setDemoLinkedStudentId] = useState('');

  // 保護者と生徒の紐付け変更
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [actingId,  setActingId]  = useState<string | null>(null);
  const [listMsg,   setListMsg]   = useState('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [creating,     setCreating]     = useState(false);
  const [createMsg,    setCreateMsg]    = useState('');

  const router  = useRouter();
  const supabase = createClient();

  async function loadUsers() {
    // users テーブルはRLSで自分の行しか読めないため、管理者用APIから全件取得する
    try {
      const res = await fetch('/api/admin/users');
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'ユーザー取得に失敗しました。'); return; }
      setUsers(json.users ?? []);
    } catch {
      setError('ユーザー取得に失敗しました。');
    }
  }

  useEffect(() => {
    (async () => {
      // 管理者チェック
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login-epis'); return; }
      const role = await getUserRole(user.id);
      if (role !== 'admin') { router.replace('/weekly'); return; }
      setCurrentUserId(user.id);

      await loadUsers();
      setLoading(false);
    })();
  }, []);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace('/login-epis');
  }

  async function handleSlackSend() {
    setSlackSending(true);
    setSlackMsg('');
    try {
      const cronSecret = prompt('CRON_SECRET を入力してください：');
      if (!cronSecret) { setSlackSending(false); return; }

      const res = await fetch('/api/cron/daily-report', {
        headers: { Authorization: `Bearer ${cronSecret}` },
      });
      const data = await res.json();
      if (res.ok) {
        setSlackMsg(`✅ 送信完了（${data.studentsReported}名分）`);
      } else {
        setSlackMsg(`❌ ${data.error}`);
      }
    } catch {
      setSlackMsg('❌ 送信に失敗しました。');
    } finally {
      setSlackSending(false);
    }
  }

  async function handleSeedDemoData() {
    if (!confirm(`デモユーザー（democ3・democ2・democ1）を作成し、${currentMonth}月分の学習記録を挿入します。\n既存の記録は上書きされ、ログイン用のパスワードも Demo2026! に揃えます。よろしいですか？`)) return;
    setSeeding(true);
    setSeedMsg('');
    try {
      const res = await fetch('/api/admin/seed-demo-data', { method: 'POST' });  // 今月（日本時間）の分
      const data = await res.json();
      if (res.ok) {
        const summary = (data.results as { userId: string; action: string; login?: string; recordsInserted: number; reviewsInserted: number; reviewErrors: string[] }[])
          .map(r => {
            const loginLabel = r.login === 'created' ? ' / ログイン作成' : r.login === 'password_reset' ? ' / パスワード再設定' : '';
            const base = `${r.userId}: ${r.action === 'created' ? '新規作成' : '既存'}${loginLabel} / 学習${r.recordsInserted}件 振返${r.reviewsInserted}件`;
            return r.reviewErrors?.length ? `${base} ⚠️エラー:${r.reviewErrors.join(', ')}` : base;
          })
          .join('\n');
        setSeedMsg(`✅ 完了 — \n${summary}`);
        await loadUsers();
      } else {
        setSeedMsg(`❌ ${data.error}`);
      }
    } catch {
      setSeedMsg('❌ 実行に失敗しました。');
    } finally {
      setSeeding(false);
    }
  }

  async function handleCreateDemoUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateMsg('');
    try {
      const res = await fetch('/api/admin/create-demo-user', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          userId:   demoUserId.trim(),
          password: demoPassword,
          role:     demoRole,
          name:     demoName.trim() || undefined,
          linkedStudentId: demoRole === 'parent' && demoLinkedStudentId ? demoLinkedStudentId : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        const linkedName = data.linkedStudentId
          ? users.find(u => u.id === data.linkedStudentId)?.name || '生徒'
          : null;
        setCreateMsg(
          `✅ 作成完了：${data.name || data.userId}（${demoRole === 'student' ? '生徒' : '保護者'}）　ID: ${data.userId}` +
          (linkedName ? `　紐付け先：${linkedName}` : ''),
        );
        setDemoUserId('');
        setDemoPassword('');
        setDemoName('');
        setDemoLinkedStudentId('');
        // 一覧を再取得
        await loadUsers();
      } else {
        setCreateMsg(`❌ ${data.error}`);
      }
    } catch {
      setCreateMsg('❌ 作成に失敗しました。');
    } finally {
      setCreating(false);
    }
  }

  // 保護者と生徒の紐付けを変更（空文字で解除）
  async function handleLinkParent(parentId: string, studentId: string) {
    setLinkingId(parentId);
    setListMsg('');
    try {
      const res = await fetch('/api/admin/link-parent', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ parentId, studentId: studentId || null }),
      });
      const data = await res.json();
      if (res.ok) {
        const parentName  = users.find(u => u.id === parentId)?.name || '保護者';
        const studentName = users.find(u => u.id === studentId)?.name || '生徒';
        setListMsg(studentId
          ? `✅ ${parentName} を ${studentName} に紐付けました。`
          : `✅ ${parentName} の紐付けを解除しました。`);
        await loadUsers();
      } else {
        setListMsg(`❌ ${data.error}`);
      }
    } catch {
      setListMsg('❌ 紐付けの更新に失敗しました。');
    } finally {
      setLinkingId(null);
    }
  }

  // 役割を変更
  async function handleChangeRole(target: UserRow, newRole: string) {
    if (newRole === target.role) return;
    const name = target.name || '（名前未設定）';
    if (!confirm(
      `${name} の役割を「${roleLabel[target.role] ?? target.role}」から「${roleLabel[newRole] ?? newRole}」に変更します。\n\n` +
      '※ エピスミントサイトのアカウントは、次回ログイン時にミントサイト側の種別で役割が更新される場合があります。\n' +
      '※ 保護者でなくなる場合は、生徒との紐付けも解除されます。\n\nよろしいですか？'
    )) return;
    setActingId(target.id);
    setListMsg('');
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method:  'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ role: newRole }),
      });
      const data = await res.json();
      if (res.ok) {
        setListMsg(`✅ ${name} の役割を「${roleLabel[newRole] ?? newRole}」に変更しました。`);
        await loadUsers();
      } else {
        setListMsg(`❌ ${data.error}`);
      }
    } catch {
      setListMsg('❌ 役割の変更に失敗しました。');
    } finally {
      setActingId(null);
    }
  }

  // ユーザーを削除
  async function handleDeleteUser(target: UserRow) {
    const name = target.name || '（名前未設定）';
    if (!confirm(
      `${name}（${roleLabel[target.role] ?? target.role}）を削除します。\n\n` +
      '学習記録・テスト成績・過去問演習・振返りなど、このユーザーのデータもすべて削除され、元に戻せません。\n' +
      '※ エピスミントサイト側のアカウントは削除されません。再度ログインすると、新しい空のアカウントとして登録されます。\n\n本当に削除しますか？'
    )) return;
    setActingId(target.id);
    setListMsg('');
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        setListMsg(`✅ ${name} を削除しました。`);
        await loadUsers();
      } else {
        setListMsg(`❌ ${data.error}`);
      }
    } catch {
      setListMsg('❌ ユーザーの削除に失敗しました。');
    } finally {
      setActingId(null);
    }
  }

  const roleLabel: Record<string, string> = {
    student: '生徒',
    parent:  '保護者',
    admin:   '管理者',
  };

  const roleBadgeColor: Record<string, string> = {
    student: '#e8f4fd',
    parent:  '#fef3e8',
    admin:   '#edfaf1',
  };

  const roleTextColor: Record<string, string> = {
    student: '#0075de',
    parent:  '#e67e22',
    admin:   '#27ae60',
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f6f5f4' }}>
        <p style={{ color: '#a39e98' }}>読み込み中...</p>
      </div>
    );
  }

  const students = users.filter(u => u.role === 'student');
  const parents  = users.filter(u => u.role === 'parent');
  const admins   = users.filter(u => u.role === 'admin');

  return (
    <div style={{ minHeight: '100vh', background: '#f6f5f4', padding: '24px' }}>
      <div style={{ maxWidth: '900px', margin: '0 auto' }}>

        {/* ヘッダー */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="18" height="18" rx="3" fill="#0075de" />
              <rect x="5.6" y="7" width="12.7" height="2" rx="1" fill="white" />
              <rect x="5.6" y="11" width="8.9" height="2" rx="1" fill="white" />
              <rect x="5.6" y="15" width="10.3" height="2" rx="1" fill="white" />
            </svg>
            <div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: 'rgba(0,0,0,0.95)' }}>管理者ダッシュボード</div>
              <div style={{ fontSize: '12px', color: '#a39e98' }}>まなびログ</div>
            </div>
          </div>
          <button
            onClick={handleSignOut}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '7px 12px', borderRadius: '6px', border: '1px solid rgba(0,0,0,0.1)',
              background: '#ffffff', fontSize: '13px', color: '#615d59',
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            <LogOut size={14} /> ログアウト
          </button>
        </div>

        {error && (
          <div style={{ background: '#fff5f5', border: '1px solid rgba(220,38,38,0.15)', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: '#c0392b' }}>
            {error}
          </div>
        )}

        {/* サマリーカード */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
          {[
            { label: '生徒',   count: students.length, color: '#0075de' },
            { label: '保護者', count: parents.length,  color: '#e67e22' },
            { label: '管理者', count: admins.length,   color: '#27ae60' },
          ].map(({ label, count, color }) => (
            <div key={label} style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', padding: '20px', textAlign: 'center' }}>
              <div style={{ fontSize: '28px', fontWeight: 700, color }}>{count}</div>
              <div style={{ fontSize: '13px', color: '#615d59', marginTop: '4px' }}>{label}</div>
            </div>
          ))}
        </div>

        {/* 先生向けガイド */}
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', padding: '20px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BookOpen size={16} color="#0B6E7D" />
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>先生向けガイド</div>
                <div style={{ fontSize: '12px', color: '#a39e98', marginTop: '2px' }}>管理機能の紹介と使い方をご覧いただけます</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {[
                { label: '機能紹介',   href: 'https://claude.ai/code/artifact/fc73a69e-7e54-4fb3-99df-5ba96de77ff0' },
                { label: '使い方ガイド', href: 'https://claude.ai/code/artifact/2ed6d771-3c4b-4f8c-b982-dd3c983d9d35' },
              ].map(({ label, href }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '8px 16px', borderRadius: '8px',
                    background: '#0B6E7D', color: '#ffffff',
                    fontSize: '13px', fontWeight: 600, textDecoration: 'none',
                  }}
                >
                  <BookOpen size={14} /> {label}
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* ランキング・通知 */}
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', padding: '20px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Trophy size={16} color="#F59E0B" />
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>学習ランキング</div>
                <div style={{ fontSize: '12px', color: '#a39e98', marginTop: '2px' }}>生徒の学習時間ランキングを確認できます</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <PushNotificationButton />
              <Link
                href="/ranking"
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '8px 16px', borderRadius: '8px',
                  background: '#F59E0B', color: '#ffffff',
                  fontSize: '13px', fontWeight: 600, textDecoration: 'none',
                }}
              >
                <Trophy size={14} /> ランキングを見る
              </Link>
            </div>
          </div>
        </div>

        {/* デモデータ挿入 */}
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', padding: '20px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>デモデータを挿入（{currentMonth}月分）</div>
              <div style={{ fontSize: '12px', color: '#a39e98', marginTop: '2px' }}>
                中3・中2・中1の3人分のサンプル学習記録を一括作成します（毎月1日にも自動で挿入されます）
              </div>
            </div>
            <button
              onClick={handleSeedDemoData}
              disabled={seeding}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 16px', borderRadius: '6px', border: 'none',
                background: seeding ? '#a39e98' : '#0075de',
                color: '#ffffff', fontSize: '13px', fontWeight: 600,
                cursor: seeding ? 'default' : 'pointer', fontFamily: 'inherit',
              }}
            >
              {seeding ? <><Loader2 size={14} className="animate-spin" /> 実行中...</> : <><Database size={14} /> デモデータを挿入</>}
            </button>
          </div>
          {seedMsg && (
            <div style={{ marginTop: '12px', fontSize: '12px', color: seedMsg.startsWith('✅') ? '#27ae60' : '#c0392b', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
              {seedMsg}
            </div>
          )}
          <div style={{ marginTop: '10px', padding: '10px 12px', background: '#f6f5f4', borderRadius: '6px', fontSize: '12px', color: '#615d59', lineHeight: 1.6 }}>
            <strong>作成されるアカウント</strong><br />
            democ3 / Demo2026! — 田中 凛（中3）難関高校受験・5教科を毎日学習<br />
            democ2 / Demo2026! — 鈴木 蒼（中2）部活と両立・週3部活<br />
            democ1 / Demo2026! — 佐藤 陽（中1）マイペース・英数中心
          </div>
        </div>

        {/* Slack日報手動送信 */}
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', padding: '20px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>Slack日報を今すぐ送信</div>
              <div style={{ fontSize: '12px', color: '#a39e98', marginTop: '2px' }}>通常は毎朝7:00に自動送信されます</div>
            </div>
            <button
              onClick={handleSlackSend}
              disabled={slackSending}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 16px', borderRadius: '6px', border: 'none',
                background: slackSending ? '#a39e98' : '#4a154b',
                color: '#ffffff', fontSize: '13px', fontWeight: 600,
                cursor: slackSending ? 'default' : 'pointer', fontFamily: 'inherit',
              }}
            >
              {slackSending ? <><RefreshCw size={14} /> 送信中...</> : <><Send size={14} /> 送信</>}
            </button>
          </div>
          {slackMsg && (
            <div style={{ marginTop: '12px', fontSize: '13px', color: slackMsg.startsWith('✅') ? '#27ae60' : '#c0392b' }}>
              {slackMsg}
            </div>
          )}
        </div>

        {/* 合格最低点の管理 */}
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', padding: '20px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <GraduationCap size={16} color="#0075de" />
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>合格最低点（参考）の管理</div>
                <div style={{ fontSize: '12px', color: '#a39e98', marginTop: '2px' }}>過去問演習画面に表示する学校別の目安を登録します</div>
              </div>
            </div>
            <Link
              href="/admin/passing-scores"
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 16px', borderRadius: '8px',
                background: '#0075de', color: '#ffffff',
                fontSize: '13px', fontWeight: 600, textDecoration: 'none',
              }}
            >
              管理画面を開く
            </Link>
          </div>
        </div>

        {/* 学習アプリの管理 */}
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', padding: '20px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <LayoutGrid size={16} color="#0075de" />
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>学習アプリの管理</div>
                <div style={{ fontSize: '12px', color: '#a39e98', marginTop: '2px' }}>生徒の「学習アプリ」タブに表示する外部アプリを登録します</div>
              </div>
            </div>
            <Link
              href="/admin/learning-apps"
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 16px', borderRadius: '8px',
                background: '#0075de', color: '#ffffff',
                fontSize: '13px', fontWeight: 600, textDecoration: 'none',
              }}
            >
              管理画面を開く
            </Link>
          </div>
        </div>

        {/* デモアカウント作成 */}
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', marginBottom: '20px', overflow: 'hidden' }}>
          {/* アコーディオンヘッダー */}
          <button
            onClick={() => { setShowCreateForm(v => !v); setCreateMsg(''); }}
            style={{
              width: '100%', padding: '18px 20px', border: 'none', background: 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <UserPlus size={16} color="#615d59" />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>デモアカウントを作成</div>
                <div style={{ fontSize: '12px', color: '#a39e98', marginTop: '2px' }}>エピスIDに依存しないデモ用ログインアカウントを発行します</div>
              </div>
            </div>
            {showCreateForm
              ? <ChevronUp size={16} color="#a39e98" />
              : <ChevronDown size={16} color="#a39e98" />
            }
          </button>

          {/* フォーム本体 */}
          {showCreateForm && (
            <div style={{ padding: '0 20px 20px', borderTop: '1px solid rgba(0,0,0,0.06)' }}>
              <form onSubmit={handleCreateDemoUser} style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '16px' }}>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={labelStyle}>ユーザーID <span style={{ color: '#c0392b' }}>*</span></label>
                    <input
                      type="text"
                      value={demoUserId}
                      onChange={e => setDemoUserId(e.target.value)}
                      required
                      placeholder="例：demo01"
                      pattern="[a-zA-Z0-9]+"
                      title="アルファベットと数字のみ"
                      style={inputStyle}
                    />
                    <div style={{ fontSize: '11px', color: '#a39e98', marginTop: '4px' }}>アルファベット・数字のみ</div>
                  </div>
                  <div>
                    <label style={labelStyle}>パスワード <span style={{ color: '#c0392b' }}>*</span></label>
                    <input
                      type="text"
                      value={demoPassword}
                      onChange={e => setDemoPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="6文字以上"
                      style={inputStyle}
                    />
                    <div style={{ fontSize: '11px', color: '#a39e98', marginTop: '4px' }}>ログイン時に使用するパスワード</div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={labelStyle}>表示名</label>
                    <input
                      type="text"
                      value={demoName}
                      onChange={e => setDemoName(e.target.value)}
                      placeholder="例：デモ生徒A"
                      style={inputStyle}
                    />
                    <div style={{ fontSize: '11px', color: '#a39e98', marginTop: '4px' }}>省略時はセットアップ画面で設定</div>
                  </div>
                  <div>
                    <label style={labelStyle}>役割 <span style={{ color: '#c0392b' }}>*</span></label>
                    <div style={{ display: 'flex', gap: '8px', marginTop: '2px' }}>
                      {(['student', 'parent'] as const).map(r => (
                        <label key={r} style={{
                          display: 'flex', alignItems: 'center', gap: '6px',
                          padding: '7px 14px', borderRadius: '6px', cursor: 'pointer',
                          border: `1px solid ${demoRole === r ? '#0075de' : '#dddddd'}`,
                          background: demoRole === r ? '#e8f4fd' : '#ffffff',
                          fontSize: '13px', fontWeight: demoRole === r ? 600 : 400,
                          color: demoRole === r ? '#0075de' : '#615d59',
                          flex: 1, justifyContent: 'center',
                        }}>
                          <input
                            type="radio"
                            name="demoRole"
                            value={r}
                            checked={demoRole === r}
                            onChange={() => setDemoRole(r)}
                            style={{ display: 'none' }}
                          />
                          {r === 'student' ? '生徒' : '保護者'}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {demoRole === 'parent' && (
                  <div>
                    <label htmlFor="demoLinkedStudent" style={labelStyle}>紐付ける生徒</label>
                    <select
                      id="demoLinkedStudent"
                      value={demoLinkedStudentId}
                      onChange={e => setDemoLinkedStudentId(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="">選択しない（あとで設定）</option>
                      {students.map(s => (
                        <option key={s.id} value={s.id}>{s.name || `（名前未設定）${s.id.slice(0, 8)}`}</option>
                      ))}
                    </select>
                    <div style={{ fontSize: '11px', color: '#a39e98', marginTop: '4px' }}>
                      選んだ生徒の学習記録を、この保護者が閲覧できるようになります
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creating}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                    padding: '10px 20px', borderRadius: '6px', border: 'none',
                    background: creating ? '#a39e98' : '#0075de', color: '#ffffff',
                    fontSize: '14px', fontWeight: 600,
                    cursor: creating ? 'default' : 'pointer', fontFamily: 'inherit',
                    alignSelf: 'flex-start',
                  }}
                >
                  {creating
                    ? <><Loader2 size={14} className="animate-spin" /> 作成中...</>
                    : <><UserPlus size={14} /> アカウントを作成</>
                  }
                </button>

                {createMsg && (
                  <div style={{
                    padding: '10px 14px', borderRadius: '6px', fontSize: '13px',
                    background: createMsg.startsWith('✅') ? '#edfaf1' : '#fff5f5',
                    color:      createMsg.startsWith('✅') ? '#27ae60' : '#c0392b',
                    border: `1px solid ${createMsg.startsWith('✅') ? 'rgba(39,174,96,0.2)' : 'rgba(220,38,38,0.15)'}`,
                  }}>
                    {createMsg}
                  </div>
                )}
              </form>
            </div>
          )}
        </div>

        {/* ユーザー一覧 */}
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '16px 20px', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
            <Users size={16} color="#615d59" />
            <span style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>
              登録ユーザー一覧（{users.length}名）
            </span>
          </div>

          {listMsg && (
            <div style={{
              padding: '10px 20px', fontSize: '13px',
              background: listMsg.startsWith('✅') ? '#f0fdf4' : '#fff5f5',
              color: listMsg.startsWith('✅') ? '#15803d' : '#c0392b',
              borderBottom: '1px solid rgba(0,0,0,0.06)',
            }}>
              {listMsg}
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f9f8f7' }}>
                  {['名前', '役割', '紐付け先の生徒', '登録日', '操作'].map(h => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 600, color: '#615d59', whiteSpace: 'nowrap' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => (
                  <tr key={u.id} style={{ borderTop: i === 0 ? 'none' : '1px solid rgba(0,0,0,0.05)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 500, color: 'rgba(0,0,0,0.85)' }}>
                      {u.role === 'student' ? (
                        <Link
                          href={`/admin/students/${u.id}`}
                          style={{
                            color: '#0075de', textDecoration: 'none', fontWeight: 600,
                            borderBottom: '1px solid rgba(0,117,222,0.3)',
                          }}
                        >
                          {u.name || '（未設定）'}
                        </Link>
                      ) : (
                        u.name || '（未設定）'
                      )}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        display: 'inline-block', padding: '2px 8px', borderRadius: '4px',
                        fontSize: '12px', fontWeight: 600,
                        background: roleBadgeColor[u.role] ?? '#f0f0f0',
                        color: roleTextColor[u.role] ?? '#333',
                      }}>
                        {roleLabel[u.role] ?? u.role}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      {u.role === 'parent' ? (
                        <select
                          aria-label={`${u.name || '保護者'}の紐付け先の生徒`}
                          value={u.linked_student_id ?? ''}
                          disabled={linkingId === u.id}
                          onChange={e => handleLinkParent(u.id, e.target.value)}
                          style={{
                            ...inputStyle, width: 'auto', minWidth: '160px',
                            padding: '5px 8px', fontSize: '13px',
                            color: u.linked_student_id ? 'rgba(0,0,0,0.85)' : '#c0392b',
                          }}
                        >
                          <option value="">未設定</option>
                          {students.map(s => (
                            <option key={s.id} value={s.id}>{s.name || `（名前未設定）${s.id.slice(0, 8)}`}</option>
                          ))}
                        </select>
                      ) : (
                        <span style={{ color: '#dddddd' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#a39e98', whiteSpace: 'nowrap' }}>
                      {new Date(u.created_at).toLocaleDateString('ja-JP')}
                    </td>
                    <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                      {u.id === currentUserId ? (
                        <span style={{ fontSize: '12px', color: '#a39e98' }}>（ログイン中）</span>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <select
                            aria-label={`${u.name || 'ユーザー'}の役割を変更`}
                            value={u.role}
                            disabled={actingId === u.id}
                            onChange={e => handleChangeRole(u, e.target.value)}
                            style={{ ...inputStyle, width: 'auto', padding: '5px 8px', fontSize: '13px' }}
                          >
                            <option value="student">生徒</option>
                            <option value="parent">保護者</option>
                            <option value="admin">管理者</option>
                          </select>
                          <button
                            type="button"
                            aria-label={`${u.name || 'ユーザー'}を削除`}
                            disabled={actingId === u.id || u.role === 'admin'}
                            title={u.role === 'admin' ? '管理者は、先に役割を変更してから削除できます' : '削除'}
                            onClick={() => handleDeleteUser(u)}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '4px',
                              padding: '5px 10px', borderRadius: '6px',
                              border: '1px solid rgba(192,57,43,0.3)', background: '#ffffff',
                              color: u.role === 'admin' ? '#dddddd' : '#c0392b',
                              fontSize: '12px', fontFamily: 'inherit',
                              cursor: actingId === u.id || u.role === 'admin' ? 'default' : 'pointer',
                            }}
                          >
                            <Trash2 size={13} /> 削除
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
