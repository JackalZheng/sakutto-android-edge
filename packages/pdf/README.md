# @sakutto/pdf

## Install

```sh
npm install @sakutto/pdf
```

Pure Sakutto PDF layout and fitting. Pass extracted `TextPiece`s to `groupLines`, and pass the
result and optional figure geometry to `layoutPage`. Then size translations with `fitText`,
providing a width measurement callback for your chosen font. Dimensions are in PDF page points,
with geometry measured from the top left. The package does not open or render PDFs, download
anything, or depend on a PDF viewer.
