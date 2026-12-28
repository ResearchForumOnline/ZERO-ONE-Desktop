# ZERO ONE 8.6.0

- Select your existing SpectraMind Q ZChip Fit 3 model in OpenZero. Its full digest is checked before the built-in CPU engine starts. No second copy is needed.
- Inspect V14 words offline. Compare ZChip and ZMath signed values, flip bits and see when a recovery candidate exists.
- The built-in llama.cpp runtime moves to b12969. OpenZero Gemma4 E2B remains the recommended lightweight model. The experimental Fusion model remains excluded.
- Setup and cancellation now isolate the active engine from an earlier process ending late.

Fit 3 requires the pinned 30.13 GB GGUF and at least 16 GB of RAM. We recommend 32 GB or more. Review the model terms before use. The path is kept only for the current session.
