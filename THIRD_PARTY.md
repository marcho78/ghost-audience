# Third-party credits

The [project license](LICENSE) covers the original Ghost Audience code and artwork. The components below retain their own terms. Model weights are downloaded separately.

| Component | Source and terms | How it is used |
| --- | --- | --- |
| Blood 0.0.22 | [Anomaly](https://github.com/anomalyco/blood/tree/v0.0.22), MIT | Setup fetches the compiler and the packages pinned in `package.lock`. |
| llama.blood | [Hemant](https://github.com/Heman10x-NGU/llama.blood/tree/b725c792a00561ce2406c39f865bef27572a77e1), MIT | Setup downloads the inference source, adjusts workspace paths and builds it into the local executable. The source archive includes the blood-metal attribution. |
| Llama 3.2 3B Instruct | [Meta model](https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct), [Q4_K_M quantization by bartowski](https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF) | Built with Llama. The saved rounds contain model-generated text. See the [Llama 3.2 Community License](https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct/blob/main/LICENSE.txt) and [acceptable use policy](https://www.llama.com/llama3_2/use-policy/). |
| Qwen3 4B | [Qwen team GGUF](https://huggingface.co/Qwen/Qwen3-4B-GGUF), [Apache 2.0](https://huggingface.co/Qwen/Qwen3-4B-GGUF/blob/main/LICENSE) | Optional model, supplied by the user |
| Jersey 10 | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/jersey10), [SIL OFL 1.1](web/fonts/jersey-10-OFL.txt) | Bundled WOFF2 display face |
| Space Grotesk | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/spacegrotesk), [SIL OFL 1.1](web/fonts/space-grotesk-OFL.txt) | Bundled WOFF2 text face |
| Playwright | [Microsoft](https://github.com/microsoft/playwright), Apache 2.0 | Optional development dependency |

The live source picker can fetch text from [X](https://publish.x.com/), [NASA](https://www.nasa.gov/) and [Hacker News](https://github.com/HackerNews/API). The bundled examples use sample drafts and locally generated responses. Review the source material and its terms before sharing an export.

## Blood

MIT License

Copyright (c) 2026 Anomaly

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## llama.blood

MIT License

Copyright (c) 2026 Hemant

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## blood-metal

MIT License

Copyright (c) 2026 blood-metal contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
