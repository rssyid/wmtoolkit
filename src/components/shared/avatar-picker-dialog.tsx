/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState, useEffect } from "react";
import {
  Shuffle,
  Check,
  Palette,
  Layers,
  Smile,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type DiceBearStyle = "micah" | "open-peeps" | "big-smile" | "big-ears";

export interface DiceBearStyleOption {
  id: DiceBearStyle;
  label: string;
  creator: string;
  description: string;
}

export const DICEBEAR_STYLES: DiceBearStyleOption[] = [
  {
    id: "micah",
    label: "Micah",
    creator: "Micah Lanier",
    description: "Karakter minimalis modern dengan aksen warna estetis",
  },
  {
    id: "open-peeps",
    label: "Open Peeps",
    creator: "Pablo Stanley",
    description: "Karakter ilustrasi tangan dengan ekspresi khas",
  },
  {
    id: "big-smile",
    label: "Big Smile",
    creator: "Ashley Seo",
    description: "Karakter kartun ramah dengan senyuman ceria",
  },
  {
    id: "big-ears",
    label: "Big Ears",
    creator: "The Visual Team",
    description: "Karakter kartun jenaka dengan telinga ekspresif",
  },
];

export const PRESET_SEEDS = [
  "Budi",
  "Siti",
  "Agus",
  "Dewi",
  "Rian",
  "Maya",
  "Eko",
  "Putri",
  "Doni",
  "Lina",
  "Fajar",
  "Rani",
];

export const RANDOM_SEEDS_POOL = [
  "Bambang",
  "Kartika",
  "Surya",
  "Indra",
  "Widodo",
  "Teguh",
  "Hendra",
  "Novi",
  "Bayu",
  "Alya",
  "Reza",
  "Farah",
  "Dimas",
  "Anisa",
  "Aditya",
  "Wulan",
  "Ilham",
  "Rizky",
  "Nadia",
  "Saputra",
];

export const BG_COLORS = [
  { id: "", label: "Transparan", isTransparent: true, swatchClass: "bg-surface border-dashed" },
  { id: "dcfce7", label: "Mint", isTransparent: false, swatchClass: "avatar-swatch-mint" },
  { id: "b6e3f4", label: "Biru", isTransparent: false, swatchClass: "avatar-swatch-blue" },
  { id: "c0aede", label: "Lavender", isTransparent: false, swatchClass: "avatar-swatch-lavender" },
  { id: "ffdfbf", label: "Peach", isTransparent: false, swatchClass: "avatar-swatch-peach" },
  { id: "ffd5dc", label: "Mawar", isTransparent: false, swatchClass: "avatar-swatch-rose" },
];

export function buildDiceBearUrl(style: DiceBearStyle, seed: string, bgColor?: string): string {
  const cleanSeed = encodeURIComponent((seed || "User").trim());
  const base = `https://api.dicebear.com/9.x/${style}/svg?seed=${cleanSeed}`;
  if (bgColor && bgColor.trim()) {
    return `${base}&backgroundColor=${bgColor.trim()}`;
  }
  return base;
}

export function parseDiceBearUrl(url?: string): {
  style: DiceBearStyle;
  seed: string;
  bgColor: string;
} | null {
  if (!url || !url.includes("api.dicebear.com")) return null;
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const candidate = parts[1] as DiceBearStyle;
    const validStyles: DiceBearStyle[] = ["micah", "open-peeps", "big-smile", "big-ears"];
    if (!validStyles.includes(candidate)) return null;
    const seed = parsed.searchParams.get("seed") || "User";
    const bgColor = parsed.searchParams.get("backgroundColor") || "";
    return {
      style: candidate,
      seed,
      bgColor,
    };
  } catch {
    return null;
  }
}

interface AvatarPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentAvatarUrl?: string;
  onSelectAvatar: (avatarUrl: string) => void;
  userFullName?: string;
}

export function AvatarPickerDialog({
  open,
  onOpenChange,
  currentAvatarUrl,
  onSelectAvatar,
  userFullName,
}: AvatarPickerDialogProps) {
  const [selectedStyle, setSelectedStyle] = useState<DiceBearStyle>("micah");
  const [seed, setSeed] = useState<string>("Budi");
  const [bgColor, setBgColor] = useState<string>("");

  // Initialize or restore state when dialog opens
  useEffect(() => {
    if (open) {
      const parsed = parseDiceBearUrl(currentAvatarUrl);
      if (parsed) {
        setSelectedStyle(parsed.style);
        setSeed(parsed.seed);
        setBgColor(parsed.bgColor);
      } else if (userFullName && userFullName.trim()) {
        const first = userFullName.trim().split(" ")[0];
        setSeed(first || "Budi");
      }
    }
  }, [open, currentAvatarUrl, userFullName]);

  const activeUrl = buildDiceBearUrl(selectedStyle, seed, bgColor);

  const handleRandomize = () => {
    const randomIndex = Math.floor(Math.random() * RANDOM_SEEDS_POOL.length);
    const randomSuffix = Math.floor(Math.random() * 90 + 10);
    setSeed(`${RANDOM_SEEDS_POOL[randomIndex]}${randomSuffix}`);
  };

  const handleApply = () => {
    onSelectAvatar(activeUrl);
    onOpenChange(false);
  };

  const activeStyleInfo = DICEBEAR_STYLES.find((s) => s.id === selectedStyle) || DICEBEAR_STYLES[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent scrollable className="max-w-2xl sm:rounded-lg">
        {/* Header */}
        <DialogHeader className="bg-sidebar">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-md bg-brand-subtle border border-brand-border text-brand-subtle-text flex items-center justify-center shrink-0">
              <Smile className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-ink-primary">
                Pilih karakter avatar
              </DialogTitle>
              <DialogDescription className="text-xs text-ink-secondary mt-0.5">
                Pilih salah satu dari 4 gaya ilustrasi, lalu tentukan karakter atau kata kunci sesuai keinginan Anda.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="p-5 space-y-5">
          {/* Style Selector Tabs */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span id="avatar-style-label" className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                Gaya ilustrasi
              </span>
              <span className="text-[11px] text-ink-muted">
                Karya: {activeStyleInfo.creator}
              </span>
            </div>

            <div
              role="group"
              aria-labelledby="avatar-style-label"
              className="grid grid-cols-2 sm:grid-cols-4 rounded-md p-1 bg-sidebar border border-line gap-1"
            >
              {DICEBEAR_STYLES.map((style) => {
                const isSelected = selectedStyle === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedStyle(style.id)}
                    className={cn(
                      "rounded-sm text-xs py-2 px-2.5 flex flex-col items-center gap-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      isSelected
                        ? "bg-surface text-ink-primary border border-line-subtle font-semibold"
                        : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                    )}
                  >
                    <span className="font-semibold">{style.label}</span>
                    <span className="text-[9px] text-ink-muted font-mono">
                      {style.id}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-ink-muted mt-1.5 italic">
              {activeStyleInfo.description}
            </p>
          </div>

          {/* Active Preview & Controls Card */}
          <div className="p-4 rounded-lg border border-line bg-sidebar flex flex-col sm:flex-row items-center gap-4">
            {/* Enlarged Avatar Preview */}
            <div className="relative group shrink-0">
              <div className="w-24 h-24 rounded-lg border-2 border-brand-border bg-surface shadow-sm overflow-hidden flex items-center justify-center p-1.5">
                <img
                  src={activeUrl}
                  alt={seed}
                  width={80}
                  height={80}
                  className="w-full h-full object-contain"
                  loading="eager"
                />
              </div>
              <Badge
                variant="outline"
                className="absolute -bottom-2 -right-2 bg-brand text-ink-on-accent border-0 text-[9px] px-1.5 py-0 shadow-sm"
              >
                Aktif
              </Badge>
            </div>

            {/* Seed Controls */}
            <div className="flex-1 w-full space-y-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="avatar-seed-input" className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
                    <Smile className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    Kata kunci karakter
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[11px] text-brand-subtle-text hover:bg-brand-subtle gap-1"
                    onClick={handleRandomize}
                  >
                    <Shuffle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    Acak karakter
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    id="avatar-seed-input"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    placeholder="Contoh: Budi, Siti, atau nama Anda"
                    className="h-8 text-xs font-mono"
                    maxLength={35}
                  />
                  {seed && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Hapus teks kata kunci"
                      className="h-8 w-8 text-ink-muted hover:text-ink-primary shrink-0"
                      onClick={() => setSeed("")}
                      title="Hapus teks"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Background Color Swatches */}
              <div>
                <span id="avatar-bgcolor-label" className="text-xs font-medium text-ink-primary flex items-center gap-1.5 mb-1.5">
                  <Palette className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                  Warna latar belakang
                </span>
                <div role="group" aria-labelledby="avatar-bgcolor-label" className="flex items-center gap-2 flex-wrap">
                  {BG_COLORS.map((bg) => {
                    const isSelected = bgColor === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setBgColor(bg.id)}
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 min-h-[44px] sm:min-h-0 rounded-md text-[11px] border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                          isSelected
                            ? "border-brand bg-brand-subtle text-brand-subtle-text font-semibold"
                            : "border-line hover:border-line-strong text-ink-secondary bg-surface"
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "w-3 h-3 rounded-full border border-line",
                            bg.swatchClass
                          )}
                        />
                        <span>{bg.label}</span>
                        {isSelected && <Check className="w-3 h-3 text-brand ml-0.5" strokeWidth={2} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Preset Gallery Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span id="avatar-preset-label" className="text-xs font-semibold text-ink-primary">
                Koleksi pilihan cepat (12 karakter)
              </span>
              <span className="text-[11px] text-ink-muted">
                Klik salah satu avatar untuk memilih
              </span>
            </div>

            <div role="group" aria-labelledby="avatar-preset-label" className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
              {PRESET_SEEDS.map((presetSeed) => {
                const presetUrl = buildDiceBearUrl(selectedStyle, presetSeed, bgColor);
                const isCurrentSeed = seed.trim().toLowerCase() === presetSeed.toLowerCase();

                return (
                  <button
                    key={presetSeed}
                    type="button"
                    aria-pressed={isCurrentSeed}
                    onClick={() => setSeed(presetSeed)}
                    className={cn(
                      "group relative flex flex-col items-center justify-center p-2 rounded-lg border transition-colors duration-150 text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      isCurrentSeed
                        ? "border-brand ring-2 ring-[var(--focus-ring)] bg-brand-subtle"
                        : "border-line bg-surface hover:bg-surface-hover"
                    )}
                  >
                    <div className="w-12 h-12 rounded-md overflow-hidden flex items-center justify-center bg-canvas">
                      <img
                        src={presetUrl}
                        alt={presetSeed}
                        width={48}
                        height={48}
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-150"
                        loading="lazy"
                      />
                    </div>
                    <span className="text-[10px] font-medium text-ink-primary mt-1 truncate max-w-full">
                      {presetSeed}
                    </span>
                    {isCurrentSeed && (
                      <div className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-brand text-ink-on-accent flex items-center justify-center shadow-sm">
                        <Check className="w-2.5 h-2.5" strokeWidth={2.25} aria-hidden="true" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </DialogBody>

        {/* Footer */}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-11 sm:h-8 text-xs"
          >
            Batal
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleApply}
            className="h-11 sm:h-8 text-xs gap-1.5"
          >
            <Check className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            Gunakan avatar ini
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
