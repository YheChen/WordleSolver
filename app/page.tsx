import { Header } from "@/components/wordle/header";
import { Solver } from "@/components/wordle/solver";
import { BenchmarkCard } from "@/components/wordle/benchmark-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 sm:py-10">
      <Header />

      <Tabs defaultValue="solver" className="gap-6">
        <TabsList className="self-center sm:self-start">
          <TabsTrigger value="solver">Solver</TabsTrigger>
          <TabsTrigger value="benchmark">Benchmark</TabsTrigger>
        </TabsList>

        <TabsContent value="solver">
          <Solver />
        </TabsContent>

        <TabsContent value="benchmark">
          <div className="mx-auto max-w-2xl">
            <BenchmarkCard />
          </div>
        </TabsContent>
      </Tabs>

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
    </main>
  );
}
