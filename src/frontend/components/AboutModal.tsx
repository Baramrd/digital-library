"use client";

import { Info, X } from "lucide-react";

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

/** Editorial About modal introducing TerasBuku, its collection stats, and search modes. */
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
            Katalog pencarian buku digital berbasis Sistem Temu Kembali
            Informasi.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5 py-1 text-sm leading-relaxed">
          <p className="text-muted-foreground">
            TerasBuku membantu Anda menelusuri koleksi buku berbahasa Inggris
            berdasarkan judul, penulis, genre, dan deskripsi secara cepat dan
            relevan.
          </p>

          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5">
              <dt className="text-xs text-muted-foreground">
                Buku dalam koleksi
              </dt>
              <dd className="mt-0.5 font-serif text-xl font-semibold text-foreground tabular-nums">
                {collectionSize.toLocaleString("id-ID")}
              </dd>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5">
              <dt className="text-xs text-muted-foreground">
                Kata unik terindeks
              </dt>
              <dd className="mt-0.5 font-serif text-xl font-semibold text-foreground tabular-nums">
                {vocabSize.toLocaleString("id-ID")}
              </dd>
            </div>
          </dl>

          <Separator />

          <section className="flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Mode Pencarian
            </h3>
            <ul className="flex flex-col gap-2 text-muted-foreground">
              <li>
                <strong className="text-foreground">VSM (TF-IDF):</strong>{" "}
                Memeringkat buku berdasarkan kemiripan teks pencarian terhadap
                isi koleksi menggunakan <em>Cosine Similarity</em>.
              </li>
              <li>
                <strong className="text-foreground">BM25:</strong> Pemeringkatan
                probabilistik yang menyeimbangkan frekuensi kata dan panjang
                teks buku.
              </li>
              <li>
                <strong className="text-foreground">Boolean:</strong> Pencarian
                logika menggunakan operator{" "}
                <code className="font-mono text-xs text-foreground">AND</code>,{" "}
                <code className="font-mono text-xs text-foreground">OR</code>,{" "}
                <code className="font-mono text-xs text-foreground">NOT</code>,
                dan tanda kurung; menampilkan seluruh buku yang memenuhi kondisi
                tanpa skor peringkat.
              </li>
            </ul>
            <p className="text-xs text-muted-foreground">
              Bila beberapa buku memperoleh skor yang sama, urutan ditentukan
              berdasarkan rating tertinggi dan jumlah ulasan terbanyak.
            </p>
          </section>

          <Separator />

          <p className="text-xs text-muted-foreground">
            Data katalog bersumber dari Goodreads · Proyek Sistem Temu Kembali
            Informasi.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
