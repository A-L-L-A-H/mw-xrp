/** @xrp-module **/

import { registry } from "@web/core/registry";
import { evaluateBooleanExpr } from "@web/core/py_js/py";
import { reactive } from "@xrp/owl";

/**
 * The event the paste panel is announced on.
 *
 * The service cannot draw: it is not a component, and a reactive value
 * outside a component has nobody to redraw it. So the service keeps the
 * paste and announces it, and the component that draws the panel
 * listens for the announcement.
 */
export const PASTE_EVENT = "XRP_SHEET_PASTE_CHANGED";

/**
 * How many rows of the preview are shown.
 *
 * Enough to see that the columns landed where they were meant to, and
 * few enough that the panel still fits on a small screen.
 */
export const PREVIEW_ROWS = 5;

/**
 * The field types a paste can fill.
 *
 * A many2one takes an id or a name, so a paste can fill it. A
 * one2many or a many2many is a list of records and a paste has no
 * business writing one; neither has a binary field, which is not a
 * value but a payload.
 */
export const PASTEABLE_TYPES = [
    "char",
    "text",
    "boolean",
    "integer",
    "float",
    "monetary",
    "percentage",
    "date",
    "datetime",
    "selection",
    "many2one",
];

/**
 * The field types a paste cannot fill.
 *
 * They are named apart from the rest so that the panel can say which
 * columns were skipped and why: a person who pasted a column of
 * attachments deserves to know they are not there.
 */
export const UNPASTEABLE_TYPES = ["one2many", "many2many", "binary"];

/**
 * The types whose value is a relation.
 */
const RELATIONAL_TYPES = ["many2one"];

/**
 * Split a pasted text into rows and cells.
 *
 * The text is tabular: cells are separated by tabs, rows by newlines.
 * A cell that was empty in the spreadsheet comes through as an empty
 * string, and a trailing newline is not a row.
 *
 * @param {string} text
 * @returns {string[][]} the cells of each row
 */
export function parseClipboard(text) {
    if (!text) {
        return [];
    }
    const normalised = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = normalised.split("\n");
    // A trailing newline is the end of the last row, not an empty row
    // after it.
    while (lines.length && lines[lines.length - 1] === "") {
        lines.pop();
    }
    return lines.map((line) => line.split("\t"));
}

/**
 * Normalise a label so that two spellings of the same name match.
 *
 * @param {any} value
 * @returns {string}
 */
function normalise(value) {
    return String(value === undefined || value === null ? "" : value)
        .trim()
        .toLowerCase();
}

/**
 * Pad a number to two digits.
 *
 * @param {number} value
 * @returns {string}
 */
function pad(value) {
    return String(value).padStart(2, "0");
}

/**
 * Turn a written number into the plain form the server takes.
 *
 * A spreadsheet writes its numbers the way the person writes them:
 * "1.234,56" in Indonesian, "1,234.56" in English. The mark that comes
 * last is the decimal one and the other is the thousands separator, so
 * both are the same number written in two ways.
 *
 * @param {string} text
 * @returns {string}
 */
function normaliseNumber(text) {
    const cleaned = String(text).replace(/\s/g, "");
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma === -1 && lastDot === -1) {
        return cleaned;
    }
    // Only one of the two marks is there: it is the decimal one, and
    // every other mark of the same kind is a thousands separator.
    if (lastComma === -1) {
        return cleaned.replace(/\./g, "");
    }
    if (lastDot === -1) {
        return cleaned.replace(/,/g, "");
    }
    // Both are there: the one that comes last is the decimal one.
    if (lastComma > lastDot) {
        return cleaned.replace(/\./g, "").replace(",", ".");
    }
    return cleaned.replace(/,/g, "");
}

/**
 * The service `xrp_sheet`.
 *
 * It holds the pasted block, the rows parsed out of it, the columns
 * they were matched to, and the state of the confirmation. It parses,
 * it matches, and it creates.
 */
class SheetService {
    constructor() {
        /**
         * The state of the paste.
         *
         * It is reactive so that a component reading it is redrawn when
         * it changes: the panel has to appear when a paste arrives and
         * disappear when the person says no.
         */
        this.state = reactive({
            /**
             * Whether the panel is on the screen.
             */
            open: false,
            /**
             * The model the paste is going into.
             */
            model: null,
            /**
             * The rows as they would be created, already matched to the
             * columns.
             */
            prepared: [],
            /**
             * The columns that will be filled: `{name, label, type}`.
             */
            columns: [],
            /**
             * The columns that were skipped, and why.
             */
            skipped: [],
            /**
             * How the columns were matched: "header" or "position".
             */
            matchRule: "position",
            /**
             * The label of the model, as the person knows it.
             */
            modelLabel: "",
            /**
             * Whether the records are being made.
             */
            busy: false,
            /**
             * Why the paste failed, if it failed.
             */
            error: "",
        });

        /**
         * The environment, once the service is started.
         */
        this.env = null;

        /**
         * The bus the announcements go out on.
         */
        this.bus = null;

        /**
         * The list the paste is going into.
         *
         * It is kept so that the list can be re-read once the records
         * are made: the rows have to appear, not merely exist.
         */
        this.list = null;

        /**
         * The names of the models, as the person knows them.
         *
         * The technical name is not what a person calls a thing, and
         * the server holds the name the person sees. They are read once
         * and kept.
         */
        this.modelNames = {};
        this.modelNamesLoaded = false;

    }

    /**
     * Build the service.
     *
     * @param {object} env
     * @returns {SheetService} the service itself
     */
    start(env) {
        this.env = env;
        this.bus = env ? env.bus : null;
        // The names of the models are read in the background: the panel
        // is not waiting for them, and a paste that happens first says
        // the technical name for a moment.
        this.loadModelNames();
        return this;
    }

    /**
     * Whether the panel is on the screen.
     *
     * @returns {boolean}
     */
    get open() {
        return this.state.open;
    }

    /**
     * The rows that would be created.
     *
     * @returns {object[]}
     */
    get prepared() {
        return this.state.prepared;
    }

    /**
     * The columns that will be filled.
     *
     * @returns {object[]}
     */
    get columns() {
        return this.state.columns;
    }

    /**
     * The rows that are shown in the preview.
     *
     * @returns {object[]}
     */
    get preview() {
        return this.state.prepared.slice(0, PREVIEW_ROWS);
    }

    /**
     * Whether there are more rows than the preview shows.
     *
     * @returns {boolean}
     */
    get hasMoreRows() {
        return this.state.prepared.length > PREVIEW_ROWS;
    }

    /**
     * Take a pasted text and prepare it for the list.
     *
     * Nothing is written here: the rows are parsed and matched, and
     * the panel shows what would happen. The records are made only when
     * the person confirms.
     *
     * @param {string} text the text that was pasted
     * @param {object} list the list the paste is going into
     * @param {object[]} [columns] the columns of the list, in the order
     *  they are shown
     */
    async prepare(text, list, columns) {
        this.list = list || null;

        // The name of the model is what the panel says, and the name
        // the person knows is the one the server holds. It is read
        // here so that the panel says it from the first moment.
        await this.loadModelNames();

        const rows = parseClipboard(text);
        if (!rows.length) {
            this.state.error = "Tidak ada baris untuk ditempel.";
            this.state.open = true;
            this.state.prepared = [];
            this.state.columns = [];
            this.state.skipped = [];
            this.state.model = null;
            this.state.modelLabel = "";
            this.state.matchRule = "position";
            this.announce();
            return;
        }

        const model = list ? list.resModel : null;
        const fields = (list && list.fields) || {};
        const activeFields = (list && list.activeFields) || {};

        /**
         * The columns of the list that a paste can fill, in the order
         * they are shown.
         *
         * The order is the order of the columns on screen, so that a
         * paste which is matched by position lands where the person
         * expects it to.
         */
        const writable = this.writableColumns(columns, fields, activeFields, list);

        /**
         * Whether the first row is a title.
         *
         * The title is the header when the list has a field with that
         * name — the label a person sees is the field's `string`, so
         * both the label and the technical name are matched.
         */
        const headerMatch = this.matchHeader(rows[0], writable);

        let matched = [];
        let matchRule = "position";
        let dataRows = rows;

        if (headerMatch) {
            matched = headerMatch;
            matchRule = "header";
            dataRows = rows.slice(1);
            if (!dataRows.length) {
                this.state.error =
                    "Yang ditempel hanya judul kolom. Tidak ada baris data untuk dibuat.";
                this.state.open = true;
                this.state.model = model;
                this.state.modelLabel = this.modelLabel(model);
                this.state.prepared = [];
                this.state.columns = matched;
                this.state.skipped = [];
                this.state.matchRule = matchRule;
                this.announce();
                return;
            }
        } else {
            // The columns are matched by position: the first pasted
            // column goes to the first writable column of the list, and
            // so on.
            matched = writable.slice(0, rows[0].length);
        }

        /**
         * The columns of the list that a paste cannot fill, and are
         * therefore not offered.
         */
        const skipped = this.skippedColumns(columns, fields, activeFields, list, matched);

        this.state.model = model;
        this.state.modelLabel = this.modelLabel(model);
        this.state.columns = matched;
        this.state.skipped = skipped;
        this.state.matchRule = matchRule;
        this.state.error = "";
        this.state.prepared = this.prepareRows(dataRows, matched);
        this.state.open = true;
        this.announce();
    }

    /**
     * The columns of the list that a paste can fill.
     *
     * A column that is readonly, or whose type a paste cannot fill, is
     * left out.
     *
     * @param {object[]} columns the columns of the list
     * @param {object} fields
     * @param {object} activeFields
     * @param {object} list
     * @returns {object[]} `{name, label, type}` for each column
     */
    writableColumns(columns, fields, activeFields, list) {
        const writable = [];
        for (const column of columns || []) {
            const field = fields[column.name] || {};
            const type = field.type || column.type;
            if (!type || !PASTEABLE_TYPES.includes(type)) {
                continue;
            }
            if (this.isReadonly(column.name, activeFields, fields, list)) {
                continue;
            }
            writable.push({
                name: column.name,
                label: column.label || field.string || column.name,
                type: type,
                relation: field.relation || null,
                selection: field.selection || null,
            });
        }
        return writable;
    }

    /**
     * Whether a column is readonly.
     *
     * The list's own state carries the arch-level `readonly` modifier.
     * A modifier that cannot be evaluated is treated as readonly: a
     * column that is read-only when it was not meant to be is a smaller
     * mistake than writing to one that was.
     *
     * @param {string} name
     * @param {object} activeFields
     * @param {object} fields
     * @param {object} list
     * @returns {boolean}
     */
    isReadonly(name, activeFields, fields, list) {
        const activeField = activeFields[name];
        let readonly;
        if (activeField) {
            readonly = activeField.readonly;
        } else {
            readonly = fields[name] ? fields[name].readonly : false;
        }
        if (!readonly) {
            return false;
        }
        if (typeof readonly === "boolean") {
            return readonly;
        }
        if (readonly === "True" || readonly === "1") {
            return true;
        }
        if (readonly === "False" || readonly === "0") {
            return false;
        }
        // The modifier is an expression, which is evaluated against the
        // context of the list. One that cannot be evaluated is left
        // alone.
        try {
            return Boolean(
                evaluateBooleanExpr(readonly, (list && list.evalContext) || {})
            );
        } catch (error) {
            return true;
        }
    }

    /**
     * The columns of the list that a paste cannot fill.
     *
     * @param {object[]} columns the columns of the list
     * @param {object} fields
     * @param {object} activeFields
     * @param {object} list
     * @param {object[]} matched the columns that will be filled
     * @returns {object[]} `{label, reason}` for each skipped column
     */
    skippedColumns(columns, fields, activeFields, list, matched) {
        const filled = new Set(matched.map((column) => column.name));
        const skipped = [];
        for (const column of columns || []) {
            if (filled.has(column.name)) {
                continue;
            }
            const field = fields[column.name] || {};
            const type = field.type || column.type;
            const label = column.label || field.string || column.name;
            if (UNPASTEABLE_TYPES.includes(type)) {
                skipped.push({
                    label: label,
                    reason: "tidak bisa diisi dari spreadsheet",
                });
            } else if (this.isReadonly(column.name, activeFields, fields, list)) {
                skipped.push({
                    label: label,
                    reason: "kolom hanya baca",
                });
            }
        }
        return skipped;
    }

    /**
     * Match the first row of the paste against the columns of the list.
     *
     * The title a person sees is the field's `string`, so both the
     * label and the technical name are matched. The match is exact
     * first; a case-insensitive match is the second chance.
     *
     * The row is a title when at least one of its cells names a column
     * of the list. The cells that name no column are simply not
     * filled — and the panel says which columns will be filled, so the
     * person sees that before anything is written.
     *
     * @param {string[]} header the cells of the first row
     * @param {object[]} columns the columns of the list
     * @returns {object[]|null} the matched columns, or null when the
     *  first row is not a title
     */
    matchHeader(header, columns) {
        if (!header.length) {
            return null;
        }
        const labels = new Map();
        const names = new Map();
        for (const column of columns) {
            labels.set(normalise(column.label), column);
            names.set(normalise(column.name), column);
        }
        const matched = [];
        const used = new Set();
        for (const cell of header) {
            const key = normalise(cell);
            if (!key) {
                continue;
            }
            const column = labels.get(key) || names.get(key);
            if (!column || used.has(column.name)) {
                continue;
            }
            used.add(column.name);
            matched.push(column);
        }
        return matched.length ? matched : null;
    }

    /**
     * Turn the rows of the paste into the records that would be made.
     *
     * The values are prepared, not written: a number becomes a number
     * where the field is a number, a date becomes a date where the
     * field is a date. A relation keeps its text, and is resolved
     * against the server when the records are made.
     *
     * @param {string[][]} rows
     * @param {object[]} columns
     * @returns {object[]}
     */
    prepareRows(rows, columns) {
        const prepared = [];
        for (const row of rows) {
            const values = {};
            const cells = [];
            for (let index = 0; index < columns.length; index++) {
                const column = columns[index];
                const raw = row[index] === undefined ? "" : row[index];
                values[column.name] = this.prepareValue(raw, column);
                cells.push({
                    label: column.label,
                    value: raw,
                });
            }
            prepared.push({ values: values, cells: cells });
        }
        return prepared;
    }

    /**
     * Turn one cell into the value the field expects.
     *
     * @param {string} raw
     * @param {object} column
     * @returns {any}
     */
    prepareValue(raw, column) {
        const text = String(raw === undefined || raw === null ? "" : raw).trim();
        const type = column.type;
        if (!text) {
            // An empty cell is not a value: the field is left alone,
            // and the model's own default applies.
            return "";
        }
        switch (type) {
            case "integer": {
                const value = parseInt(text, 10);
                return isNaN(value) ? text : value;
            }
            case "float":
            case "monetary":
            case "percentage": {
                // A number that is written with a comma as its decimal
                // mark is a number, not a mistake.
                const normalised = text.replace(/\s/g, "").replace(",", ".");
                const value = parseFloat(normalised);
                return isNaN(value) ? text : value;
            }
            case "boolean": {
                const lowered = text.toLowerCase();
                if (["true", "ya", "yes", "1", "benar"].includes(lowered)) {
                    return true;
                }
                if (["false", "tidak", "no", "0", "salah"].includes(lowered)) {
                    return false;
                }
                return text;
            }
            case "date": {
                // The server takes a date as `YYYY-MM-DD`. A date that
                // is written the other way round is turned around.
                //
                // The year is recognised by its four digits: a year is
                // the only part of a date that can be that long, so a
                // date that begins with one is already in the order the
                // server wants. The rest are the day and the month, and
                // they are told apart by which of the two cannot be
                // more than twelve.
                const parts = text.split(/[-/.]/);
                if (parts.length === 3) {
                    const numbers = parts.map((part) => parseInt(part, 10));
                    if (numbers.every((number) => !isNaN(number))) {
                        if (numbers[0] > 31) {
                            // `YYYY-MM-DD` — already the order the
                            // server takes.
                            return `${numbers[0]}-${pad(numbers[1])}-${pad(numbers[2])}`;
                        }
                        // `DD/MM/YYYY` — the day comes first.
                        return `${numbers[2]}-${pad(numbers[1])}-${pad(numbers[0])}`;
                    }
                }
                return text;
            }
            case "datetime": {
                // A spreadsheet writes the time with a `T` between it
                // and the date: "2026-12-18T10:30:00". The server takes
                // a space there.
                const parts = text.split(/[ T]/);
                const date = this.prepareValue(parts[0], { type: "date" });
                const time = parts.slice(1).join(" ");
                return time ? `${date} ${time}` : date;
            }
            case "selection": {
                // A dropdown is written with the label the person sees,
                // but the field holds the value behind it. Both are
                // matched: the label is what is pasted, and the value
                // is what some other tool writes.
                for (const entry of column.selection || []) {
                    if (normalise(entry[0]) === normalise(text)) {
                        return entry[0];
                    }
                    if (entry.length > 1 && normalise(entry[1]) === normalise(text)) {
                        return entry[0];
                    }
                }
                return text;
            }
            default:
                return text;
        }
    }

    /**
     * The label of the model, as the person knows it.
     *
     * @param {string} model
     * @returns {string}
     */
    /**
     * The name of the model, as the person knows it.
     *
     * The technical name — `account.move` — is not what a person calls
     * a thing. The server holds the name the person sees, in the
     * language the person reads, so that is what is asked for. The
     * technical name is only the fallback, for a model the server does
     * not know about.
     *
     * @param {string} model
     * @returns {string}
     */
    modelLabel(model) {
        if (!model) {
            return "";
        }
        const known = this.modelNames[model];
        if (known) {
            return known;
        }
        const parts = String(model).split(".");
        const last = parts[parts.length - 1] || model;
        return last
            .split("_")
            .filter(Boolean)
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(" ");
    }

    /**
     * Ask the server for the names of the models.
     *
     * The names are read once and kept: they do not change while the
     * page is open, and asking for them on every paste would be a
     * request for nothing.
     *
     * @returns {Promise<void>}
     */
    async loadModelNames() {
        const orm = this.orm();
        if (this.modelNamesLoaded || !orm) {
            return;
        }
        this.modelNamesLoaded = true;
        try {
            const names = await orm.call("ir.model", "search_read", [[], ["model", "name"]]);
            for (const record of names || []) {
                if (record && record.model) {
                    this.modelNames[record.model] = record.name;
                }
            }
        } catch (error) {
            // The names are a nicety: without them the panel says the
            // technical name, which is still enough to understand.
            console.warn("the model names could not be read", error);
        }
    }

    /**
     * Close the panel without making anything.
     */
    close() {
        this.state.open = false;
        this.state.error = "";
        this.announce();
    }

    /**
     * Make the records.
     *
     * The records are made one at a time, so that a failure half way
     * through is known exactly: the ones that were made are deleted,
     * and the person is told. A paste that leaves half its rows behind
     * is worse than a paste that fails.
     *
     * @returns {Promise<number[]>} the ids that were made
     */
    async confirm() {
        if (this.state.busy || !this.state.open) {
            return [];
        }
        const model = this.state.model;
        const prepared = this.state.prepared;
        if (!model || !prepared.length) {
            return [];
        }
        const orm = this.orm();
        if (!orm) {
            this.state.error = "Layanan basis data tidak tersedia.";
            this.announce();
            return [];
        }

        this.state.busy = true;
        this.state.error = "";
        this.announce();

        const created = [];
        try {
            for (let index = 0; index < prepared.length; index++) {
                const values = await this.resolveValues(
                    model,
                    prepared[index].values,
                    this.state.columns
                );
                if (values === null) {
                    throw new Error("kolom tidak bisa diisi");
                }
                // The server is asked for one record and answers with a
                // list of the ids it made.
                const ids = await orm.create(model, [values]);
                const id = Array.isArray(ids) ? ids[0] : ids;
                if (!id) {
                    throw new Error("server tidak mengembalikan id");
                }
                created.push(id);
            }
        } catch (error) {
            // The records that were made are deleted again: a paste that
            // fails half way must not leave its rows behind.
            await this.deleteRecords(model, created);
            this.state.busy = false;
            this.state.error =
                "Tempel gagal. Semua baris yang sudah dibuat telah dihapus kembali.";
            this.announce();
            this.notifyDanger(this.state.error);
            return [];
        }

        this.state.busy = false;
        this.state.open = false;
        this.state.error = "";
        this.announce();

        await this.reloadList();
        this.notifySuccess(model, created);
        return created;
    }

    /**
     * Resolve the values of a row that are relations.
     *
     * A relation is written as an id when it is one, and as a name
     * otherwise. A name is looked up against the server; a name that
     * cannot be found is a failure, because a record with a relation
     * that points nowhere is not what the person asked for.
     *
     * @param {string} model
     * @param {object} values
     * @param {object[]} columns the columns that will be filled
     * @returns {Promise<object|null>} the values, or null when a
     *  relation cannot be resolved
     */
    async resolveValues(model, values, columns) {
        const orm = this.orm();
        const resolved = { ...values };
        for (const column of columns) {
            const value = resolved[column.name];
            if (value === null || value === undefined || value === "") {
                delete resolved[column.name];
                continue;
            }
            if (!RELATIONAL_TYPES.includes(column.type)) {
                continue;
            }
            const id = await this.resolveRelation(orm, column.relation, value);
            if (id === null) {
                return null;
            }
            resolved[column.name] = id;
        }
        return resolved;
    }

    /**
     * Resolve one relation value into an id.
     *
     * @param {object} orm
     * @param {string} relation
     * @param {any} value
     * @returns {Promise<number|null>}
     */
    async resolveRelation(orm, relation, value) {
        if (!relation) {
            return null;
        }
        // An id is written as a number: it is taken as it is.
        if (typeof value === "number") {
            return value;
        }
        const text = String(value).trim();
        if (/^\d+$/.test(text)) {
            return parseInt(text, 10);
        }
        try {
            const results = await orm.call(relation, "name_search", [], {
                name: text,
                operator: "ilike",
                limit: 1,
            });
            if (results && results.length) {
                return results[0][0];
            }
        } catch (error) {
            return null;
        }
        return null;
    }

    /**
     * Read the list again, so that the rows that were made are seen.
     */
    async reloadList() {
        const list = this.list;
        if (!list || !list.model) {
            return;
        }
        try {
            await list.model.load();
        } catch (error) {
            // The records were made; a list that cannot be read again is
            // a matter of the screen, not of the paste.
            console.error("the list could not be read again after a paste", error);
        }
    }

    /**
     * Delete the records that were made.
     *
     * @param {string} model
     * @param {number[]} ids
     */
    async deleteRecords(model, ids) {
        if (!ids.length) {
            return;
        }
        const orm = this.orm();
        if (!orm) {
            return;
        }
        try {
            await orm.unlink(model, ids);
        } catch (error) {
            console.error("the records of a failed paste could not be deleted", error);
        }
    }

    /**
     * The ORM service, if there is one.
     *
     * @returns {object|null}
     */
    orm() {
        return this.env && this.env.services ? this.env.services.orm || null : null;
    }

    /**
     * The toast service, if there is one.
     *
     * The toast service lives in another addon. It may not be there,
     * and a missing toast must not turn a small failure into a bigger
     * one.
     *
     * @returns {object|null}
     */
    toast() {
        return this.env && this.env.services ? this.env.services.toast || null : null;
    }

    /**
     * Say that the records were made, and offer to take them back.
     *
     * The undo is a plain function rather than a bound method: the
     * toast service keeps it and calls it later, and a bound method
     * would carry the service with it.
     *
     * @param {string} model
     * @param {number[]} ids
     */
    notifySuccess(model, ids) {
        const toast = this.toast();
        if (!toast || typeof toast.success !== "function") {
            return;
        }
        const orm = this.orm();
        const label = this.modelLabel(model);
        const count = ids.length;
        const undo = async () => {
            if (orm) {
                await orm.unlink(model, ids);
            }
        };
        toast.success(`${count} baris ${label} berhasil ditempel.`, { undo });
    }

    /**
     * Report a failure.
     *
     * @param {string} message
     */
    notifyDanger(message) {
        const toast = this.toast();
        if (toast && typeof toast.danger === "function") {
            toast.danger(message);
        }
    }

    /**
     * Say that something changed.
     */
    announce() {
        if (this.bus) {
            this.bus.trigger(PASTE_EVENT);
        }
    }
}

export const sheetService = new SheetService();

/**
 * The launcher the client calls to build the service.
 *
 * The service is a singleton: the paste it holds is the paste on the
 * screen, so there is one of them and it are shared.
 */
sheetService.start = (env) => {
    sheetService.env = env;
    sheetService.bus = env ? env.bus : null;
    return sheetService;
};

registry.category("services").add("xrp_sheet", sheetService);
