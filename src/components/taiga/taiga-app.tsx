"use client";

import { useState } from "react";
import { LoginView } from "./login-view";
import { Workbench } from "./workbench";

export function TaigaApp({ initialUserId }: { initialUserId: number | null }) {
  const [userId, setUserId] = useState<number | null>(initialUserId);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  if (userId === null) {
    return (
      <LoginView
        sessionNotice={sessionNotice}
        onSuccess={(uid) => {
          setSessionNotice(null);
          setUserId(uid);
        }}
      />
    );
  }

  return (
    <Workbench
      userId={userId}
      onLogout={(notice) => {
        setSessionNotice(notice ?? null);
        setUserId(null);
      }}
    />
  );
}
