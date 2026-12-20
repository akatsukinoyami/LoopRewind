// Loop Rewind: when the narrator marks a death, summarise the loop and branch the chat back to the last save point.
import { branchChat } from '../../../bookmarks.js';

const MODULE = 'loopRewind';
const CHECKPOINT = /<!--\s*checkpoint\s*-->/i;
const DEATH = /<!--\s*death\s*-->/i;
const DEFAULT_SUMMARY = `Stop the story. Write a short summary of this loop: from the last <!--checkpoint--> mark to the death of {{user}}.
Include only what {{user}} saw, heard and learned: events, who did what, clues, and how {{user}} died.
5–10 short bullet points. Write in the language of the story. Output only the list.`;

const ctx = () => SillyTavern.getContext();

function settings() {
    const s = ctx().extensionSettings;
    s[MODULE] ??= {};
    s[MODULE].confirm ??= true;
    s[MODULE].summaryPrompt ??= DEFAULT_SUMMARY;
    return s[MODULE];
}

// Loop memory lives in the chat's metadata, so each chat and branch has its own.
function state() {
    const m = ctx().chatMetadata;
    m[MODULE] ??= { count: 0, memory: '' };
    return m[MODULE];
}

/** Index of the last message with a checkpoint mark before `beforeId`; 0 (the greeting) if none. */
export function findCheckpoint(chat, beforeId) {
    for (let i = beforeId - 1; i >= 0; i--) {
        if (CHECKPOINT.test(chat[i]?.mes ?? '')) return i;
    }
    return 0;
}

function updatePrompt() {
    const c = ctx();
    const { count, memory } = c.getCurrentChatId() ? state() : { count: 0 };
    const text = count
        ? `[Loop memory. {{user}} has died ${count} time(s) and returned to a save point. Only {{user}} remembers the past loops below; every other character and the world have no memory of them.\n${memory.trim()}]`
        : '';
    c.setExtensionPrompt(MODULE, text, 0 /* IN_PROMPT */, 0);
    $('#lr_count').text(count);
    $('#lr_memory').val(c.getCurrentChatId() ? state().memory : '');
}

let busy = false;

async function rewind(deathId) {
    if (busy) return;
    const c = ctx();
    if (c.groupId || c.characterId === undefined) return toastr.warning('Open a single character chat first.');
    busy = true;
    const progress = toastr.info('', 'Summarising the loop…', { timeOut: 0, extendedTimeOut: 0, tapToDismiss: false });
    try {
        const target = findCheckpoint(c.chat, deathId);
        const summary = (await c.generateQuietPrompt({ quietPrompt: settings().summaryPrompt })).trim();
        if (!summary) throw new Error('The model returned an empty summary. Nothing was changed.');

        const old = state();
        const next = { count: old.count + 1, memory: `${old.memory.trim()}\nLoop ${old.count + 1}:\n${summary}`.trim() };

        const name = await branchChat(target);
        if (!name) throw new Error('Could not create a branch.');
        // A new branch starts with empty metadata: carry the loop memory over.
        ctx().chatMetadata[MODULE] = next;
        await ctx().saveMetadata();
        updatePrompt();
        toastr.success(`Back to message #${target}.`, `Loop ${next.count}`);
    } catch (e) {
        toastr.error(e.message, 'Loop Rewind failed', { timeOut: 0 });
    } finally {
        toastr.clear(progress);
        busy = false;
    }
}

async function onMessage(mesId) {
    const c = ctx();
    const id = Number(mesId);
    if (!DEATH.test(c.chat[id]?.mes ?? '')) return;
    if (settings().confirm) {
        const ok = await c.callGenericPopup(`${c.name1} died. Summarise this loop and return to the last save point?`, c.POPUP_TYPE.CONFIRM);
        if (ok !== c.POPUP_RESULT.AFFIRMATIVE) return;
    }
    await rewind(id);
}

function addSettings() {
    const html = `
<div class="inline-drawer">
  <div class="inline-drawer-toggle inline-drawer-header"><b>Loop Rewind</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
  <div class="inline-drawer-content">
    <label class="checkbox_label"><input id="lr_confirm" type="checkbox"> Ask before rewind</label>
    <label for="lr_prompt">Summary prompt</label>
    <textarea id="lr_prompt" class="text_pole" rows="5"></textarea>
    <hr>
    <div>Loops in this chat: <b id="lr_count">0</b></div>
    <label for="lr_memory">Loop memory (this chat, editable)</label>
    <textarea id="lr_memory" class="text_pole" rows="8"></textarea>
    <div class="flex-container">
      <div id="lr_rewind" class="menu_button">Rewind now</div>
      <div id="lr_reset" class="menu_button">Reset loops</div>
    </div>
  </div>
</div>`;
    $('#extensions_settings2').append(html);
    const s = settings();
    $('#lr_confirm').prop('checked', s.confirm).on('change', e => { settings().confirm = e.target.checked; ctx().saveSettingsDebounced(); });
    $('#lr_prompt').val(s.summaryPrompt).on('input', e => { settings().summaryPrompt = e.target.value || DEFAULT_SUMMARY; ctx().saveSettingsDebounced(); });
    $('#lr_memory').on('input', e => {
        if (!ctx().getCurrentChatId()) return;
        state().memory = e.target.value;
        ctx().saveMetadataDebounced();
        updatePrompt();
    });
    $('#lr_rewind').on('click', () => rewind(ctx().chat.length));
    $('#lr_reset').on('click', async () => {
        if (!ctx().getCurrentChatId()) return;
        ctx().chatMetadata[MODULE] = { count: 0, memory: '' };
        await ctx().saveMetadata();
        updatePrompt();
    });
}

jQuery(() => {
    addSettings();
    // "Trim incomplete sentences" cuts a reply at the last "!" — that is the "<!" of our marks.
    if (ctx().powerUserSettings?.trim_sentences) {
        toastr.warning('Turn off "Trim Incomplete Sentences" in Advanced Formatting, or it cuts off the <!--checkpoint--> and <!--death--> marks.', 'Loop Rewind', { timeOut: 0 });
    }
    const { eventSource, eventTypes } = ctx();
    eventSource.on(eventTypes.MESSAGE_RECEIVED, onMessage);
    eventSource.on(eventTypes.CHAT_CHANGED, updatePrompt);
});
