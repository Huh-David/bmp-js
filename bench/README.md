# Benchmark

How long does a call take, are the colors right, and how much memory can a 70-byte file claim that says it has 10,000 x 10,000 pixels? This compares the package with seven others that read BMP files.

The figures are CPU milliseconds for a 1000 x 1000 picture, measured in December 2026 on an Apple M2 Max with Node.js 26.15. Lower is better.

|                            | 24-bit             | 24-bit, odd width  | 24-bit, V5 header  | 32-bit | 16-bit RGB565 | 8-bit palette        | 8-bit RLE          | write 24-bit | 70-byte file     |
| -------------------------- | ------------------ | ------------------ | ------------------ | ------ | ------------- | -------------------- | ------------------ | ------------ | ---------------- |
| @huh-david/bmp-js          | 0.6                | 0.7                | 0.6                | 0.7    | 1.6           | 0.7                  | 1.1                | 0.7          | rejected, 0 MB   |
| bmp-js                     | 6.4 (transparent)  | 6.0 (transparent)  | 6.0 (wrong colors) | 9.9    | error         | 4.9 (transparent)    | 4.6 (wrong colors) | 2.4          | rejected, 400 MB |
| bmp-ts                     | 10.8 (transparent) | 10.6 (transparent) | 12.7 (transparent) | 12.2   | 10.8          | 8.4 (transparent)    | 9.4 (transparent)  | 6.5          | rejected, 0 MB   |
| fast-bmp                   | 5.4                | 5.2                | 5.2                | error  | error         | 2.8 (wrong channels) | error              | 11.1         | rejected, 300 MB |
| @nktkas/bmp                | 1.0                | 1.0                | 1.0                | 1.1    | 2.0           | 2.0                  | 1.2                | 2.2          | accepted, 300 MB |
| @stacksjs/ts-bmp           | 2.8                | 2.8                | 2.8                | 3.1    | 3.2           | 2.5                  | 3.7                | 3.1          | accepted, 400 MB |
| decode-bmp                 | 24.6               | 24.1               | 24.1               | 33.8   | error         | 35.2                 | error              | -            | rejected, 0 MB   |
| @cwasm/nsbmp (WebAssembly) | 1.0                | 1.0                | 1.0                | 1.4    | 3.8           | 1.1                  | error              | -            | rejected, 0 MB   |

What the notes mean:

- **transparent**: colors are right, but alpha is 0 for a file without transparency.
- **wrong colors**: at least one pixel differs from the picture that was stored.
- **wrong channels**: the result has one value per pixel instead of a color.
- **error**: the library throws on this file.
- **accepted**: the library returns a picture although the file has almost no pixel data.

`@nktkas/bmp` comes closest and is level with this package on RLE files. Differences of about 0.1 ms are noise.

Not every library does the same work: `fast-bmp` and `@nktkas/bmp` return three bytes per pixel for 24-bit files, the others four.

## Run it yourself

```bash
pnpm bench
```

It takes about 30 seconds. Each library runs in its own process, and the best of all calls within 400 ms counts. [files.mjs](https://github.com/Huh-David/bmp-js/blob/master/bench/files.mjs) builds the test files byte by byte, so no library decides what is right. [libraries.mjs](https://github.com/Huh-David/bmp-js/blob/master/bench/libraries.mjs) shows how each one is called.
