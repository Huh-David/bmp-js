# Benchmark

```bash
pnpm bench
```

This compares the package with seven others that read BMP files. It takes about 30 seconds and checks three things: how long a call takes, whether the colors are right, and how much memory a 70-byte file that claims 10,000 x 10,000 pixels can claim.

The figures are CPU milliseconds for a 1000 x 1000 picture, measured in December 2026 on an Apple M2 Max with Node.js 26.15. Lower is better. Each library runs in its own process, and the best of all calls within 400 ms counts.

|                            | 24-bit             | 24-bit, odd width  | 24-bit, V5 header  | 32-bit | 16-bit RGB565 | 8-bit palette        | 8-bit RLE          | write 24-bit | 70-byte file     |
| -------------------------- | ------------------ | ------------------ | ------------------ | ------ | ------------- | -------------------- | ------------------ | ------------ | ---------------- |
| @huh-david/bmp-js          | 1.6                | 1.6                | 1.6                | 1.3    | 7.6           | 1.2                  | 4.1                | 2.9          | rejected, 0 MB   |
| bmp-js                     | 6.4 (transparent)  | 6.3 (transparent)  | 6.3 (wrong colors) | 10.1   | error         | 5.1 (transparent)    | 4.6 (wrong colors) | 2.5          | rejected, 400 MB |
| bmp-ts                     | 11.1 (transparent) | 10.6 (transparent) | 12.9 (transparent) | 12.4   | 10.9          | 8.4 (transparent)    | 9.3 (transparent)  | 6.6          | rejected, 0 MB   |
| fast-bmp                   | 5.5                | 5.4                | 5.5                | error  | error         | 2.9 (wrong channels) | error              | 11.4         | rejected, 300 MB |
| @nktkas/bmp                | 1.0                | 1.0                | 1.0                | 1.1    | 2.0           | 2.0                  | 1.2                | 2.2          | accepted, 300 MB |
| @stacksjs/ts-bmp           | 2.9                | 2.8                | 2.9                | 3.2    | 3.2           | 2.6                  | 3.9                | 3.3          | accepted, 400 MB |
| decode-bmp                 | 27.1               | 25.7               | 25.4               | 36.1   | error         | 37.0                 | error              | -            | rejected, 0 MB   |
| @cwasm/nsbmp (WebAssembly) | 1.1                | 1.1                | 1.1                | 1.5    | 4.1           | 1.2                  | error              | -            | rejected, 0 MB   |

What the notes mean:

- **transparent**: colors are right, but alpha is 0 for a file without transparency.
- **wrong colors**: at least one pixel differs from the picture that was stored.
- **wrong channels**: the result has one value per pixel instead of a color.
- **error**: the library throws on this file.
- **accepted**: the library returns a picture although the file has almost no pixel data.

`@nktkas/bmp` is faster than this package on most files, most clearly on 16-bit and RLE ones. `@cwasm/nsbmp` is faster on most of the files it reads and does not write BMP.

The files come from `files.mjs`, which builds them byte by byte, so no library decides what is right. `libraries.mjs` shows how each one is called.
