"use client";

import { Info, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { CEDAR_FOCUS_RING } from "@/lib/searchConfig";
import { cn } from "@/lib/utils";

/** Three-block About modal documenting the Collection, IR methods, and project context. */
export function AboutModal({
  collectionSize,
  vocabSize,
}: {
  collectionSize: number;
  vocabSize: number;
}) {
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn(
              "min-h-11 min-w-11 px-3 sm:min-h-8 sm:min-w-0",
              CEDAR_FOCUS_RING,
            )}
          />
        }
      >
        <Info data-icon="inline-start" aria-hidden="true" />
        <span>Tentang</span>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="teras-modal-panel max-h-[88dvh] overflow-y-auto overscroll-contain sm:max-w-lg"
      >
        <DialogClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className={cn(
                "absolute top-2.5 right-2.5 size-11 sm:size-8",
                CEDAR_FOCUS_RING,
              )}
            />
          }
        >
          <X aria-hidden="true" />
          <span className="sr-only">Tutup</span>
        </DialogClose>

        <DialogHeader className="pr-10">
          <DialogTitle className="font-serif text-lg font-semibold">
            Tentang TerasBuku
          </DialogTitle>
          <DialogDescription>
            Katalog buku digital dan arsitektur pencarian Information Retrieval.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-1 text-sm leading-relaxed">
          <section className="flex flex-col gap-1">
            <h3 className="font-semibold text-foreground">1. Tentang Koleksi</h3>
            <p className="text-muted-foreground">
              Mencakup{" "}
              <span className="tabular-nums">
                {collectionSize.toLocaleString("id-ID")}
              </span>{" "}
              <strong>Book</strong> berbahasa Inggris dari katalog Goodreads (
              <span className="tabular-nums">
                {vocabSize.toLocaleString("id-ID")}
              </span>{" "}
              <strong>Term</strong> unik) yang dibersihkan dan diindeks ke dalam{" "}
              <strong>Inverted Index</strong> (judul, penulis, genre, dan
              deskripsi).
            </p>
          </section>

          <Separator />

          <section className="flex flex-col gap-1.5">
            <h3 className="font-semibold text-foreground">
              2. Metode Pencarian &amp; Pemeringkatan
            </h3>
            <ul className="flex flex-col gap-1.5 text-muted-foreground">
              <li>
                <strong className="text-foreground">VSM (TF-IDF):</strong>{" "}
                Cosine Similarity untuk mengukur kedekatan vektor query dengan
                konten <strong>Book</strong>.
              </li>
              <li>
                <strong className="text-foreground">BM25 (Okapi):</strong>{" "}
                Pemeringkatan probabilistik dengan normalisasi panjang dokumen.
              </li>
              <li>
                <strong className="text-foreground">Boolean (Logika):</strong>{" "}
                Operator <code className="font-mono">AND</code>,{" "}
                <code className="font-mono">OR</code>,{" "}
                <code className="font-mono">NOT</code>, dan tanda kurung;
                menghasilkan <strong>Binary Match</strong> tanpa skor dan tanpa
                peringkat.
              </li>
              <li>
                <strong className="text-foreground">Tie-Breaking:</strong>{" "}
                Rating rata-rata tertinggi → jumlah ulasan terbanyak → ID{" "}
                <strong>Book</strong> terkecil.
              </li>
            </ul>
          </section>

          <Separator />

          <section className="flex flex-col gap-1">
            <h3 className="font-semibold text-foreground">3. Konteks Proyek</h3>
            <p className="text-muted-foreground">
              Proyek Sistem Temu Kembali Informasi (Information Retrieval) dengan{" "}
              <strong>Sampul Buku Tipografis Deterministik</strong> lokal
              bergaya <em>Clothbound Classic Folio</em>.
            </p>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Sticky bookstore top bar with TerasBuku brand, Collection badge, and navigation. */
export function TerasHeader({
  collectionSize,
  vocabSize,
  isDiscoveryActive = true,
  onResetToDiscovery,
}: {
  collectionSize: number;
  vocabSize: number;
  isDiscoveryActive?: boolean;
  onResetToDiscovery: () => void;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-border/75 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onResetToDiscovery}
            className={cn(
              "inline-flex min-h-11 min-w-11 items-center rounded-md px-1 text-left sm:min-h-9 sm:min-w-0",
              CEDAR_FOCUS_RING,
            )}
          >
            <span
              translate="no"
              className="font-serif text-xl font-semibold tracking-tight text-foreground"
            >
              TerasBuku
            </span>
          </button>
          <Badge
            variant="secondary"
            className="hidden tabular-nums sm:inline-flex"
          >
            Katalog {collectionSize.toLocaleString("id-ID")} Buku
          </Badge>
        </div>

        <nav aria-label="Navigasi utama" className="flex items-center gap-1">
          <Button
            type="button"
            variant={isDiscoveryActive ? "secondary" : "ghost"}
            size="sm"
            onClick={onResetToDiscovery}
            className={cn(
              "min-h-11 min-w-11 px-3 sm:min-h-8 sm:min-w-0",
              CEDAR_FOCUS_RING,
            )}
          >
            Jelajah
          </Button>
          <AboutModal collectionSize={collectionSize} vocabSize={vocabSize} />
        </nav>
      </div>
    </header>
  );
}
