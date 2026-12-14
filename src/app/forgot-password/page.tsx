"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPasswordPage() {
  const t = useTranslations("auth");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/v1/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    setDone(true);
    // dev convenience: the API returns the link when no mailer is configured
    if (json?.data?.resetUrl) setDevResetUrl(json.data.resetUrl);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-warm p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t("forgotTitle")}</CardTitle>
          <CardDescription>{t("forgotSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          {done ? (
            <div className="space-y-3 text-sm">
              <p>{t("forgotSent")}</p>
              {devResetUrl && (
                <p className="rounded-md bg-muted p-2 text-xs">
                  dev: <Link href={devResetUrl} className="underline">{devResetUrl}</Link>
                </p>
              )}
              <Link href="/login" className="text-muted-foreground hover:underline">
                {t("backToLogin")}
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">{t("email")}</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy || !email}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t("sendResetLink")}
              </Button>
              <p className="text-center text-sm">
                <Link href="/login" className="text-muted-foreground hover:underline">
                  {t("backToLogin")}
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
