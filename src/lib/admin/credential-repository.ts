import "server-only";
import { adminFirestore } from "../firebase/admin";

export type AdminCredential = { salt: string; hash: string; anchor: string; version: string };

export class AdminCredentialRepository {
  private ref() { return adminFirestore().collection("admin_settings").doc("credential"); }

  async get(): Promise<AdminCredential | null> {
    const snapshot = await this.ref().get();
    return snapshot.exists ? snapshot.data() as AdminCredential : null;
  }

  async replace(expected: AdminCredential | null, next: AdminCredential): Promise<boolean> {
    return adminFirestore().runTransaction(async (tx) => {
      const ref = this.ref();
      const current = (await tx.get(ref)).data() as AdminCredential | undefined;
      if ((current?.version ?? null) !== (expected?.version ?? null)) return false;
      tx.set(ref, next);
      return true;
    });
  }
}
