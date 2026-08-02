import { signIn } from './actions'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <form action={signIn} className="w-full max-w-sm space-y-4 rounded-xl border border-black/10 p-6 dark:border-white/15">
        <div>
          <h1 className="text-xl font-semibold">Recruiting Pipeline</h1>
          <p className="mt-1 text-sm opacity-60">ระบบภายในทีม HR</p>
        </div>

        {error && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        <label className="block text-sm">
          อีเมล
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            className="mt-1 w-full rounded-md border border-black/15 px-3 py-2 dark:border-white/20"
          />
        </label>

        <label className="block text-sm">
          รหัสผ่าน
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="mt-1 w-full rounded-md border border-black/15 px-3 py-2 dark:border-white/20"
          />
        </label>

        <button
          type="submit"
          className="w-full rounded-md bg-foreground px-3 py-2 text-background transition hover:opacity-90"
        >
          เข้าสู่ระบบ
        </button>
      </form>
    </main>
  )
}
