import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePasswordCriteria,
  getIncompleteProfileTarget,
  isProfileDirty,
  resolveSettingsTab,
  validateProfileForm,
} from "@/lib/settings-utils";

describe("settings-utils", () => {
  it("memvalidasi parameter tab dan membatasi akses maintenance untuk non-admin", () => {
    assert.equal(resolveSettingsTab(undefined, false), "profile");
    assert.equal(resolveSettingsTab("", true), "profile");
    assert.equal(resolveSettingsTab("tidak-valid", true), "profile");
    assert.equal(resolveSettingsTab("security", false), "security");
    assert.equal(resolveSettingsTab("APPEARANCE", false), "appearance");
    assert.equal(resolveSettingsTab("notifications", false), "notifications");
    assert.equal(resolveSettingsTab("maintenance", false), "profile");
    assert.equal(resolveSettingsTab("maintenance", true), "maintenance");
  });

  it("mendeteksi field profil kosong secara berurutan dan menentukan target fokus", () => {
    assert.deepEqual(
      getIncompleteProfileTarget({
        role: "",
        selectedLocation: "",
        bio: "",
      }),
      {
        isIncomplete: true,
        missingFields: [
          "Jabatan kedinasan",
          "Unit kerja atau kebun",
          "Catatan lingkup kerja",
        ],
        firstTargetId: "profile-jabatan",
      }
    );

    assert.deepEqual(
      getIncompleteProfileTarget({
        role: "Estate Manager",
        selectedLocation: "   ",
        bio: "Mengawasi proyek jalan",
      }),
      {
        isIncomplete: true,
        missingFields: ["Unit kerja atau kebun"],
        firstTargetId: "profile-location",
      }
    );

    assert.deepEqual(
      getIncompleteProfileTarget({
        role: "Estate Manager",
        selectedLocation: "Kebun Sei Mangkei",
        bio: "",
      }),
      {
        isIncomplete: true,
        missingFields: ["Catatan lingkup kerja"],
        firstTargetId: "profile-bio",
      }
    );

    assert.deepEqual(
      getIncompleteProfileTarget({
        role: "Estate Manager",
        selectedLocation: "Kebun Sei Mangkei",
        bio: "Koordinator teknis wilayah I",
      }),
      {
        isIncomplete: false,
        missingFields: [],
        firstTargetId: null,
      }
    );
  });

  it("memvalidasi nama lengkap, email, dan batas panjang bio", () => {
    const invalid = validateProfileForm({
      fullName: "A",
      email: "bukan-email",
      bio: "x".repeat(1001),
    });
    assert.equal(invalid.isValid, false);
    assert.ok(invalid.errors.fullName);
    assert.ok(invalid.errors.email);
    assert.ok(invalid.errors.bio);

    const valid = validateProfileForm({
      fullName: "Rasyid Dalimunthe",
      email: "rasyid@perkebunan.co.id",
      bio: "Pengawasan proyek infrastruktur kebun",
    });
    assert.equal(valid.isValid, true);
    assert.deepEqual(valid.errors, {});
  });

  it("mendeteksi dirty state profil dengan normalisasi spasi dan case email", () => {
    const base = {
      fullName: "Budi Santoso",
      email: "budi@perkebunan.co.id",
      role: "Estate Engineer",
      timeZone: "WIB",
      selectedLocation: "Kebun A",
      bio: "Penanggung jawab proyek sipil",
      avatarUrl: "",
    };

    assert.equal(
      isProfileDirty(
        { ...base, fullName: " Budi Santoso ", email: "BUDI@perkebunan.co.id" },
        base
      ),
      false
    );
    assert.equal(
      isProfileDirty({ ...base, timeZone: "WITA" }, base),
      true
    );
  });

  it("mengevaluasi seluruh kriteria kata sandi baru", () => {
    assert.deepEqual(
      evaluatePasswordCriteria({
        currentPassword: "lama123",
        newPassword: "lama123",
        confirmPassword: "lama123",
      }),
      {
        minLength: true,
        differentFromCurrent: false,
        matchesConfirm: true,
        isReady: false,
      }
    );

    assert.deepEqual(
      evaluatePasswordCriteria({
        currentPassword: "lama123",
        newPassword: "abc",
        confirmPassword: "xyz",
      }),
      {
        minLength: false,
        differentFromCurrent: true,
        matchesConfirm: false,
        isReady: false,
      }
    );

    assert.deepEqual(
      evaluatePasswordCriteria({
        currentPassword: "lama123",
        newPassword: "baru1234",
        confirmPassword: "baru1234",
      }),
      {
        minLength: true,
        differentFromCurrent: true,
        matchesConfirm: true,
        isReady: true,
      }
    );
  });
});
