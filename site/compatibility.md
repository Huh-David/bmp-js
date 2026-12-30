# Formats

| Bits per pixel | Read                             | Write |
| -------------- | -------------------------------- | ----- |
| 1              | yes                              | yes   |
| 4              | yes, also RLE4                   | yes   |
| 8              | yes, also RLE8                   | yes   |
| 16             | yes, also RGB565 and other masks | yes   |
| 24             | yes                              | yes   |
| 32             | yes, also with masks and alpha   | yes   |

Files with OS/2 core, Windows INFO, V4 and V5 headers can be read, with the top or the bottom row first. Files are written with an INFO header and without compression.

## Not supported

- JPEG or PNG data inside a BMP, and the OS/2 compressions RLE24 and Huffman. `decode` throws for them.
- Color profiles in V4 and V5 headers. They are ignored.
- Writing RLE compression.

A 16-bit pixel has 5 bits per color, and `decode` fills the rest with zeros. White therefore becomes 248 instead of 255, as in `bmp-js`.

## Where it runs

Node.js 22, 24 and 26, the versions that still get security updates, as an ES module and with `require`. The main package uses no Node.js modules and is tested in a browser as well; the [sharp adapter](/sharp) is for Node.js only. TypeScript types are included.

The package also installs and runs on Node.js 16, 18 and 20, for projects that cannot move yet. Those versions no longer get security updates, so use a supported one if you can.
