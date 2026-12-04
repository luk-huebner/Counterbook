# Testing the GSK booklet reader

The written brief supplies fictional scans for training and testing. The jury plans to bring a booklet to the live demo. The team reports USD 300 in Nebius Token Factory credits. The [verified pack analysis](GSK_PACK_ANALYSIS.md) documents 12 scans across five booklets and an on-device OCR smoke test. No labelled answer key or measured accuracy was supplied. [Written brief](../cases/GSK.txt) · [Jury notes](GSK_JURY_NOTES.md)

## What the pharmacist needs to see

For each entry, display the image region that supports the vaccine name and date. Preserve partial dates as written. Let the pharmacist correct an entry, mark it unreadable, or add an entry the reader missed. Feed confirmed facts to explicit clinical rules covering the eight mandatory vaccine groups. Missing evidence should stay visible in the consultation. The rules also use age, health situation and canton where relevant.

## First experiment with the five booklets

1. Inventory whole booklets, page layouts, writers where discernible, and supplied answer keys. If there is no key, have two teammates transcribe independently and resolve disagreements or mark the entry ambiguous. Use only the supplied fictional data. Keep uploads and corrections from live consultations ephemeral.
2. Reserve complete unseen booklets before trying prompts or training. Keep every page, crop and altered copy of one booklet together. If the pack has only one booklet, describe the result as a development exercise and leave generalisation open.
3. Compare a pretrained vision reader on the full page with the same reader on individual rows with column headers visible. Freeze both configurations before scoring the reserved set. Count correct vaccine/date pairs, omitted or invented entries, wrong-row assignments and partial dates presented as complete. Report counts and denominators.
4. Time a pharmacist reviewing the result against reading the same kind of fictional booklet manually. Record corrections and time to the sourced consultation answer. Try a case where an ambiguous year affects a status. Verify that the rules expose the missing information.
5. If development examples reveal a recurring visual error and enough independent booklets remain, fine-tune on labelled development images and compare once against the unchanged baseline on the reserved booklets. A bigger set of crops from the same writer cannot establish performance on a new booklet.

Nebius documents image inference. Its published managed training schemas do not establish an image-and-transcription upload path. Slide 11 requires on-device case handling. Use local inference on the supplied booklets. External training on pack files would require explicit clarification from GSK. The local demo currently simulates extraction. [Vision inference](https://docs.tokenfactory.nebius.com/api-reference/examples/vision-capabilities) · [Training formats](https://docs.tokenfactory.nebius.com/post-training/datasets) · [Supported training models](https://docs.tokenfactory.nebius.com/post-training/models)
