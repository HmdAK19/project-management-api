import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';
import { prisma } from '../config/prisma.js';

export class DatabaseRateLimitStore implements Store {
  private windowMs = 0;

  constructor(readonly prefix: string) {}

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const storageKey = this.storageKey(key);
    const now = BigInt(Date.now());
    const expiry = now + BigInt(this.windowMs);
    const [row] = await prisma.$queryRaw<Array<{ hits: number; expiresAt: bigint }>>`
      INSERT INTO "rate_limit_counters" ("key", "hits", "expiresAt")
      VALUES (${storageKey}, 1, ${expiry})
      ON CONFLICT ("key") DO UPDATE SET
        "hits" = CASE
          WHEN "rate_limit_counters"."expiresAt" <= ${now} THEN 1
          WHEN "rate_limit_counters"."hits" < 2147483647 THEN "rate_limit_counters"."hits" + 1
          ELSE "rate_limit_counters"."hits"
        END,
        "expiresAt" = CASE WHEN "rate_limit_counters"."expiresAt" <= ${now}
          THEN ${expiry} ELSE "rate_limit_counters"."expiresAt" END
      RETURNING "hits", "expiresAt"
    `;
    return { totalHits: row.hits, resetTime: new Date(Number(row.expiresAt)) };
  }

  async decrement(key: string): Promise<void> {
    await prisma.rateLimitCounter.updateMany({
      where: { key: this.storageKey(key), hits: { gt: 0 }, expiresAt: { gt: BigInt(Date.now()) } },
      data: { hits: { decrement: 1 } },
    });
  }

  async resetKey(key: string): Promise<void> {
    await prisma.rateLimitCounter.deleteMany({ where: { key: this.storageKey(key) } });
  }

  private storageKey(key: string): string {
    return `${this.prefix}:${key}`;
  }
}
