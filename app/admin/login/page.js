"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const supabase = createClient();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setLoading(false);
    if (error) {
      setError("Email atau password salah.");
      return;
    }
    router.replace("/admin");
  }

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 96 }}>
      <div className="card">
        <h1>Login admin</h1>
        <p className="muted">Masuk dengan email dan password yang sudah dibuatkan untuk Anda.</p>
        <form onSubmit={handleLogin}>
          <input
            type="email"
            placeholder="Email (Gmail)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          {error && <p style={{ color: "#9b2c2c", margin: 0 }}>{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? "Memproses..." : "Masuk"}
          </button>
        </form>
      </div>
    </main>
  );
}
