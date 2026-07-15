import { Header } from "@/components/wordle/header";
import { Solver } from "@/components/wordle/solver";
import { BenchmarkCard } from "@/components/wordle/benchmark-card";
import { Practice } from "@/components/wordle/practice";
import { Tabs, TabsContent } from "@/components/ui/tabs";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-6xl flex-1 flex-col px-4 py-4 sm:px-6 sm:py-8">
      {/* Tabs wraps the whole page so the Solver/Benchmark switch can live in
          the header (right side) instead of taking its own vertical row. */}
      <Tabs defaultValue="solver" className="flex flex-1 flex-col gap-5 sm:gap-6">
        <Header />

        <TabsContent value="solver">
          <Solver />
        </TabsContent>

        <TabsContent value="benchmark">
          <div className="mx-auto max-w-2xl">
            <BenchmarkCard />
          </div>
        </TabsContent>

        <TabsContent value="practice">
          <Practice />
        </TabsContent>

        <footer className="mt-auto border-t pt-6 text-center text-xs text-muted-foreground">
          Built with Next.js, FastAPI &amp; NumPy · Recommendations maximise{" "}
          <a
            href="https://en.wikipedia.org/wiki/Entropy_(information_theory)"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Shannon information gain
          </a>
        </footer>
      </Tabs>
    </main>
  );
}
