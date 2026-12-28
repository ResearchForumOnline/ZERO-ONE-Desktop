# ZERO ONE 8.9.0

Local AI now chooses its worker count from the CPU capacity available to the app. It checks the selected model's memory requirement, available disk blocks and reply budget through bundled ZMath Code. No separate compiler is needed.

If you edit a conversation while the engine is loading, the request sent to the model keeps the same messages that passed the context check. Invalid token counts or an overfull request stop before generation.

Retrying a download no longer truncates an existing partial file when the server sends a full response. ZERO ONE checks the response size and verifies the complete model before opening it. Your own Fit 3 file is still read in place.

Gemma4 E2B remains the recommended lightweight model for local chat. You can also select an existing SpectraMind Q ZChip Fit 3 file. The experimental Fusion model is excluded.
