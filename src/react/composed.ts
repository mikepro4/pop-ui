// Keys an input method has (Japanese, Chinese, Korean input): its arrows go among what a word may become, its Esc gives the word up
// and its ↵ keeps it. None of them is the field's, nor what stands round it.

/** Whether an input method has the press. The one that ends a word Safari sends after the word has ended: it is only known as key 229. */
export const isComposed = (press: { isComposing?: boolean; keyCode?: number }): boolean => Boolean(press.isComposing) || press.keyCode === 229;
