"use client";

import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import type { AccountProfile } from "@/shared/contracts/accounts";

export function AccountForm({ profile }: { readonly profile?: AccountProfile }) {
  const [registering, setRegistering] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    await send(profile ? "me" : registering ? "register" : "login", profile ? "PATCH" : "POST", body);
  }

  async function send(action: string, method: string, body?: Record<string, FormDataEntryValue>) {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/auth/${action}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (response.ok) {
        const destination = action === "me" ? "/profile" : action === "logout" ? "/login" : "/today";
        window.location.replace(new URL(destination, window.location.origin));
        return;
      }
      if (response.status === 429) setMessage("تعداد تلاش‌ها زیاد است. بعداً دوباره امتحان کنید.");
      else if (response.status === 401) setMessage("ورود ناموفق بود. اطلاعات ورود را بررسی کنید.");
      else setMessage(profile ? "ذخیره انجام نشد. ورودی‌ها را بررسی کنید." : "ورود یا ثبت حساب انجام نشد. اطلاعات را بررسی کنید.");
    } catch {
      setMessage("ارتباط با سرور برقرار نشد.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-md space-y-5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
      <h2 className="text-xl font-bold">{profile ? "پروفایل من" : registering ? "ساخت حساب" : "ورود به روبه‌فردا"}</h2>
      <form onSubmit={submit} className="space-y-4">
        {(profile || registering) && <label className="block space-y-1"><span>نام نمایشی</span>
          <Input name="displayName" defaultValue={profile?.displayName} required maxLength={120} autoComplete="name" />
        </label>}
        {profile ? <>
          <p className="break-all text-sm" dir="auto">{profile.email}</p>
          <label className="block space-y-1"><span>منطقهٔ زمانی (IANA)</span>
            <Input name="timezone" dir="ltr" defaultValue={profile.timezone} required maxLength={64} />
          </label>
          <label className="block space-y-1"><span>تقویم دلخواه</span>
            <select name="calendarPreference" defaultValue={profile.calendarPreference} className="block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
              <option value="jalali">شمسی</option><option value="gregorian">میلادی</option>
            </select>
          </label>
        </> : <>
          <label className="block space-y-1"><span>ایمیل</span>
            <Input name="email" type="email" dir="ltr" autoComplete="username" required maxLength={254} />
          </label>
          <label className="block space-y-1"><span>گذرواژه</span>
            <Input name="password" type="password" dir="ltr" autoComplete={registering ? "new-password" : "current-password"} required minLength={12} maxLength={128} />
          </label>
        </>}
        <Button type="submit" disabled={pending}>{profile ? "ذخیرهٔ پروفایل" : registering ? "ثبت‌نام" : "ورود"}</Button>
      </form>
      {message && <p role="alert" className="text-sm">{message}</p>}
      {profile
        ? <Button variant="outline" disabled={pending} onClick={() => void send("logout", "POST")}>خروج از حساب</Button>
        : <Button variant="ghost" disabled={pending} onClick={() => { setRegistering(!registering); setMessage(""); }}>
          {registering ? "حساب دارم" : "ساخت حساب"}
        </Button>}
    </section>
  );
}
