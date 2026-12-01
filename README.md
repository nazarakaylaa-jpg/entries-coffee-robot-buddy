# Tiny Robot Coffee Buddy

Entry for **Tiny Robot Coffee Buddy Art Jam**
(`u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f`) on make.fun.

## What it does

`main.ts` (Node stdlib only — no dependencies, no network) renders one
1024x1024 PNG of the cutest tiny robot buddy holding a cup of coffee and
writes it to `$MAKEFUN_OUTPUT_DIR/entry.png` (default `/output/entry.png`).

The picture is drawn procedurally, pixel by pixel: a chibi cream robot with
big expressive eyes, blush cheeks and a happy smile, holding a steaming
terracotta mug with both hands (latte heart on the coffee), in a cozy room
with a sunset window, a bookshelf, a potted plant and coffee beans on a
wooden table. Warm cream-orange-brown palette, clean dark-brown outlines,
deterministic output (fixed-seed PRNG — two runs are byte-identical).

## Run

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

Output: 1024x1024 PNG, ~31 KB (gate: max 1024x1024, max 1 MiB).

## License

MIT (see `LICENSE`).
