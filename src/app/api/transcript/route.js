import { NextResponse } from 'next/server';
import { YoutubeTranscript } from 'youtube-transcript';

// Regex: words that signal the start of a new cooking instruction
const STEP_TRIGGER = /^(all right|alright|okay|ok|now|next|first|second|third|fourth|fifth|then|finally|once|last|lastly|let'?s|go ahead|after that|at this point|from here|to start|to begin|to finish|add|mix|stir|pour|heat|cook|cut|chop|slice|dice|mince|peel|grate|season|cover|place|put|transfer|remove|take|set|let|allow|bring|reduce|simmer|boil|fry|bake|roast|grill|saut|whisk|beat|fold|combine|toss|drain|rinse|wash|pat|coat|roll|knead|rest|refrigerate|thaw|taste|adjust|serve|garnish|top|sprinkle|drizzle|squeeze|press|shape|spread|brush|flip|turn|repeat|continue|start|begin|make sure|make|when|while|use)\b/i;

const GAP_THRESHOLD_MS  = 1500;  // ≥1.5 s silence = new step
const MIN_STEP_AGE_MS   = 5000;  // new step triggers after just 5 s in current step

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export async function POST(request) {
  try {
    const { url } = await request.json();

    if (!url) {
      return NextResponse.json(
        { error: 'YouTube URL is required' },
        { status: 400 }
      );
    }

    const raw = await YoutubeTranscript.fetchTranscript(url);

    // Group raw chunks into instruction-level steps
    const segments = [];
    let cur = null;

    for (const item of raw) {
      const text = item.text.replace(/\n/g, ' ').trim();
      if (!text) continue;

      const prevEnd    = cur ? cur.rawOffset + cur.rawDuration : 0;
      const gap        = item.offset - prevEnd;
      const segmentAge = cur ? item.offset - cur.rawOffset : 0;

      const isNewStep =
        !cur ||
        gap > GAP_THRESHOLD_MS ||
        (segmentAge > MIN_STEP_AGE_MS && STEP_TRIGGER.test(text));

      if (isNewStep) {
        if (cur) segments.push(cur);
        cur = {
          offset: Math.floor(item.offset / 1000),   // seconds (for seek)
          text,
          rawOffset:   item.offset,
          rawDuration: item.duration || 0,
        };
      } else {
        cur.text       += ' ' + text;
        cur.rawDuration = (item.offset - cur.rawOffset) + (item.duration || 0);
      }
    }
    if (cur) segments.push(cur);

    // Build plain text for the ingredients extractor (unchanged field name)
    const transcript = segments
      .map(s => `[${formatTime(s.offset)}]\n${s.text}`)
      .join('\n\n');

    // Return both the plain text (for ingredients) and the structured segments
    return NextResponse.json({
      transcript,
      segments: segments.map(({ offset, text }) => ({ offset, text })),
    });

  } catch (error) {
    console.error('Error fetching transcript:', error);
    return NextResponse.json(
      { error: 'Failed to fetch transcript. Please ensure the video has closed captions available.' },
      { status: 500 }
    );
  }
}
