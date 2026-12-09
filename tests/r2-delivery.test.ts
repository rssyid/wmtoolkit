import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildAttachmentContentDisposition,
  isMatchingEtag,
} from "@/server/cloudflare-r2";

describe("r2-delivery", () => {
  it("membangun header Content-Disposition attachment dengan aman untuk nama file UTF-8", () => {
    const header = buildAttachmentContentDisposition('BAST "Final" #1.pdf');
    assert.ok(header.startsWith('attachment; filename="BAST _Final_ #1.pdf"'));
    assert.ok(header.includes("filename*=UTF-8''BAST%20%22Final%22%20%231.pdf"));
  });

  it("mencocokkan ETag dan If-None-Match termasuk weak ETag serta daftar tag", () => {
    assert.equal(isMatchingEtag('"abc123"', '"abc123"'), true);
    assert.equal(isMatchingEtag('W/"abc123"', '"abc123"'), true);
    assert.equal(isMatchingEtag('"other", "abc123"', '"abc123"'), true);
    assert.equal(isMatchingEtag("*", '"abc123"'), true);
    assert.equal(isMatchingEtag('"xyz"', '"abc123"'), false);
    assert.equal(isMatchingEtag(null, '"abc123"'), false);
  });

  it("memastikan cloudflare-r2.ts dan storage.ts tidak memiliki static import ke googleapis atau google-drive", () => {
    const rootDir = process.cwd();
    const r2Source = readFileSync(
      path.join(rootDir, "src/server/cloudflare-r2.ts"),
      "utf8"
    );
    const storageSource = readFileSync(
      path.join(rootDir, "src/server/storage.ts"),
      "utf8"
    );
    const uploadSource = readFileSync(
      path.join(rootDir, "src/app/api/upload/route.ts"),
      "utf8"
    );

    assert.equal(
      /^\s*import\s+[\s\S]*?from\s+["'](@\/server\/google-drive|googleapis)["']/m.test(
        r2Source
      ),
      false
    );
    assert.equal(
      /^\s*import\s+[\s\S]*?from\s+["'](@\/server\/google-drive|googleapis)["']/m.test(
        storageSource
      ),
      false
    );
    assert.equal(
      /^\s*import\s+[\s\S]*?from\s+["'](@\/server\/google-drive|googleapis)["']/m.test(
        uploadSource
      ),
      false
    );
  });
});
