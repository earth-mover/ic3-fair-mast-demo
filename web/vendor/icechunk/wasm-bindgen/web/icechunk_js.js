/* @ts-self-types="./icechunk_js.d.ts" */

/**
 * Compression algorithm
 * @enum {0}
 */
export const CompressionAlgorithm = Object.freeze({
    Zstd: 0, "0": "Zstd",
});

/**
 * The comparison of two versions, from `Repository.diff`.
 */
export class Diff {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(Diff.prototype);
        obj.__wbg_ptr = ptr;
        DiffFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DiffFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_diff_free(ptr, 0);
    }
    /**
     * @returns {any}
     */
    get arraysWithUpdatedChunks() {
        const ret = wasm.diff_arraysWithUpdatedChunks(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    get deletedArrays() {
        const ret = wasm.diff_deletedArrays(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    get deletedGroups() {
        const ret = wasm.diff_deletedGroups(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    get movedNodes() {
        const ret = wasm.diff_movedNodes(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    get newArrays() {
        const ret = wasm.diff_newArrays(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    get newGroups() {
        const ret = wasm.diff_newGroups(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    get updatedArrays() {
        const ret = wasm.diff_updatedArrays(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {Promise<any>}
     */
    updatedChunks() {
        const ret = wasm.diff_updatedChunks(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} path
     * @returns {UpdatedChunks}
     */
    updatedChunksOf(path) {
        const ptr0 = passStringToWasm0(path, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.diff_updatedChunksOf(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return UpdatedChunks.__wrap(ret[0]);
    }
    /**
     * @returns {any}
     */
    get updatedGroups() {
        const ret = wasm.diff_updatedGroups(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
}
if (Symbol.dispose) Diff.prototype[Symbol.dispose] = Diff.prototype.free;

export class Repository {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(Repository.prototype);
        obj.__wbg_ptr = ptr;
        RepositoryFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RepositoryFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_repository_free(ptr, 0);
    }
    /**
     * @param {any} options
     * @returns {Promise<any>}
     */
    ancestry(options) {
        const ret = wasm.repository_ancestry(this.__wbg_ptr, options);
        return ret;
    }
    /**
     * @param {string} branch
     * @param {any} options
     * @returns {Promise<any>}
     */
    compactIndexes(branch, options) {
        const ptr0 = passStringToWasm0(branch, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_compactIndexes(this.__wbg_ptr, ptr0, len0, options);
        return ret;
    }
    /**
     * @returns {any}
     */
    get config() {
        const ret = wasm.repository_config(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {Storage} storage
     * @param {any} config
     * @param {number | null | undefined} spec_version
     * @param {any} authorize_virtual_chunk_access
     * @param {boolean | null} [check_clean_root]
     * @returns {Promise<any>}
     */
    static create(storage, config, spec_version, authorize_virtual_chunk_access, check_clean_root) {
        _assertClass(storage, Storage);
        const ret = wasm.repository_create(storage.__wbg_ptr, config, isLikeNone(spec_version) ? 0x100000001 : (spec_version) >>> 0, authorize_virtual_chunk_access, isLikeNone(check_clean_root) ? 0xFFFFFF : check_clean_root ? 1 : 0);
        return ret;
    }
    /**
     * @param {string} name
     * @param {string} snapshot_id
     * @returns {Promise<any>}
     */
    createBranch(name, snapshot_id) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(snapshot_id, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.repository_createBranch(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * @param {string} name
     * @param {string} snapshot_id
     * @returns {Promise<any>}
     */
    createTag(name, snapshot_id) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(snapshot_id, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.repository_createTag(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * @param {string} branch
     * @returns {Promise<any>}
     */
    deleteBranch(branch) {
        const ptr0 = passStringToWasm0(branch, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_deleteBranch(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} tag
     * @returns {Promise<any>}
     */
    deleteTag(tag) {
        const ptr0 = passStringToWasm0(tag, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_deleteTag(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {any} options
     * @returns {Promise<any>}
     */
    diff(options) {
        const ret = wasm.repository_diff(this.__wbg_ptr, options);
        return ret;
    }
    /**
     * @returns {Promise<any>}
     */
    disabledFeatureFlags() {
        const ret = wasm.repository_disabledFeatureFlags(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Promise<any>}
     */
    enabledFeatureFlags() {
        const ret = wasm.repository_enabledFeatureFlags(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {Storage} storage
     * @param {any} storage_settings
     * @returns {Promise<any>}
     */
    static exists(storage, storage_settings) {
        _assertClass(storage, Storage);
        const ret = wasm.repository_exists(storage.__wbg_ptr, storage_settings);
        return ret;
    }
    /**
     * @returns {Promise<any>}
     */
    featureFlags() {
        const ret = wasm.repository_featureFlags(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {Storage} storage
     * @returns {Promise<any>}
     */
    static fetchConfig(storage) {
        _assertClass(storage, Storage);
        const ret = wasm.repository_fetchConfig(storage.__wbg_ptr);
        return ret;
    }
    /**
     * @param {Storage} storage
     * @param {any} storage_settings
     * @returns {Promise<any>}
     */
    static fetchSpecVersion(storage, storage_settings) {
        _assertClass(storage, Storage);
        const ret = wasm.repository_fetchSpecVersion(storage.__wbg_ptr, storage_settings);
        return ret;
    }
    /**
     * @returns {Promise<any>}
     */
    listBranches() {
        const ret = wasm.repository_listBranches(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Promise<any>}
     */
    listTags() {
        const ret = wasm.repository_listTags(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} branch
     * @returns {Promise<any>}
     */
    lookupBranch(branch) {
        const ptr0 = passStringToWasm0(branch, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_lookupBranch(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} snapshot_id
     * @returns {Promise<any>}
     */
    lookupManifestFiles(snapshot_id) {
        const ptr0 = passStringToWasm0(snapshot_id, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_lookupManifestFiles(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} snapshot_id
     * @returns {Promise<any>}
     */
    lookupSnapshot(snapshot_id) {
        const ptr0 = passStringToWasm0(snapshot_id, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_lookupSnapshot(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} tag
     * @returns {Promise<any>}
     */
    lookupTag(tag) {
        const ptr0 = passStringToWasm0(tag, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_lookupTag(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {Storage} storage
     * @param {any} config
     * @param {any} authorize_virtual_chunk_access
     * @returns {Promise<any>}
     */
    static open(storage, config, authorize_virtual_chunk_access) {
        _assertClass(storage, Storage);
        const ret = wasm.repository_open(storage.__wbg_ptr, config, authorize_virtual_chunk_access);
        return ret;
    }
    /**
     * @param {Storage} storage
     * @param {any} config
     * @param {number | null | undefined} spec_version
     * @param {any} authorize_virtual_chunk_access
     * @param {boolean | null} [check_clean_root]
     * @returns {Promise<any>}
     */
    static openOrCreate(storage, config, spec_version, authorize_virtual_chunk_access, check_clean_root) {
        _assertClass(storage, Storage);
        const ret = wasm.repository_openOrCreate(storage.__wbg_ptr, config, isLikeNone(spec_version) ? 0x100000001 : (spec_version) >>> 0, authorize_virtual_chunk_access, isLikeNone(check_clean_root) ? 0xFFFFFF : check_clean_root ? 1 : 0);
        return ret;
    }
    /**
     * @param {any} options
     * @returns {Promise<any>}
     */
    readonlySession(options) {
        const ret = wasm.repository_readonlySession(this.__wbg_ptr, options);
        return ret;
    }
    /**
     * @param {string} branch
     * @returns {Promise<any>}
     */
    rearrangeSession(branch) {
        const ptr0 = passStringToWasm0(branch, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_rearrangeSession(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} branch
     * @param {string} to_snapshot_id
     * @param {string | null} [from_snapshot_id]
     * @returns {Promise<any>}
     */
    resetBranch(branch, to_snapshot_id, from_snapshot_id) {
        const ptr0 = passStringToWasm0(branch, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(to_snapshot_id, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len1 = WASM_VECTOR_LEN;
        var ptr2 = isLikeNone(from_snapshot_id) ? 0 : passStringToWasm0(from_snapshot_id, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        var len2 = WASM_VECTOR_LEN;
        const ret = wasm.repository_resetBranch(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        return ret;
    }
    /**
     * @returns {Promise<any>}
     */
    saveConfig() {
        const ret = wasm.repository_saveConfig(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} name
     * @param {boolean | null} [setting]
     * @returns {Promise<any>}
     */
    setFeatureFlag(name, setting) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_setFeatureFlag(this.__wbg_ptr, ptr0, len0, isLikeNone(setting) ? 0xFFFFFF : setting ? 1 : 0);
        return ret;
    }
    /**
     * Register an HTTP virtual-chunk callback before creating read sessions.
     * Callbacks use the error-first convention, like Storage.newCustom.
     * @param {Function} callback
     * @returns {Promise<any>}
     */
    setHttpVirtualChunkFetcher(callback) {
        const ret = wasm.repository_setHttpVirtualChunkFetcher(this.__wbg_ptr, callback);
        return ret;
    }
    /**
     * Read the virtual chunks of the container with `urlPrefix` from `storage`.
     * See `index.d.ts`.
     * @param {string} url_prefix
     * @param {Storage} storage
     * @returns {Promise<any>}
     */
    setVirtualChunkStorage(url_prefix, storage) {
        const ptr0 = passStringToWasm0(url_prefix, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(storage, Storage);
        const ret = wasm.repository_setVirtualChunkStorage(this.__wbg_ptr, ptr0, len0, storage.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get specVersion() {
        const ret = wasm.repository_specVersion(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * @param {string} branch
     * @returns {Promise<any>}
     */
    writableSession(branch) {
        const ptr0 = passStringToWasm0(branch, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.repository_writableSession(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
}
if (Symbol.dispose) Repository.prototype[Symbol.dispose] = Repository.prototype.free;

export class Session {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(Session.prototype);
        obj.__wbg_ptr = ptr;
        SessionFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SessionFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_session_free(ptr, 0);
    }
    /**
     * @param {string} message
     * @returns {Promise<any>}
     */
    amend(message) {
        const ptr0 = passStringToWasm0(message, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.session_amend(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * The branch, or `null` for a session not on a branch.
     * @returns {any}
     */
    get branch() {
        const ret = wasm.session_branch(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string} message
     * @returns {Promise<any>}
     */
    commit(message) {
        const ptr0 = passStringToWasm0(message, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.session_commit(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @returns {any}
     */
    get config() {
        const ret = wasm.session_config(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} definition
     * @returns {Promise<any>}
     */
    createIndex(definition) {
        const ret = wasm.session_createIndex(this.__wbg_ptr, definition);
        return ret;
    }
    /**
     * @returns {Promise<any>}
     */
    discardChanges() {
        const ret = wasm.session_discardChanges(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} name
     * @returns {Promise<any>}
     */
    dropIndex(name) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.session_dropIndex(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} message
     * @returns {Promise<any>}
     */
    flush(message) {
        const ptr0 = passStringToWasm0(message, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.session_flush(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} node_path
     * @returns {Promise<any>}
     */
    getNodeId(node_path) {
        const ptr0 = passStringToWasm0(node_path, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.session_getNodeId(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    get hasUncommittedChanges() {
        const ret = wasm.session_hasUncommittedChanges(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] !== 0;
    }
    /**
     * @returns {Promise<any>}
     */
    indexStats() {
        const ret = wasm.session_indexStats(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    get isFork() {
        const ret = wasm.session_isFork(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] !== 0;
    }
    /**
     * @returns {Promise<any>}
     */
    listIndexes() {
        const ret = wasm.session_listIndexes(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {Session} other
     * @returns {Promise<any>}
     */
    merge(other) {
        _assertClass(other, Session);
        const ret = wasm.session_merge(this.__wbg_ptr, other.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {string}
     */
    get mode() {
        let deferred2_0;
        let deferred2_1;
        try {
            const ret = wasm.session_mode(this.__wbg_ptr);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free_command_export(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * @param {string} from_path
     * @param {string} to_path
     * @returns {Promise<any>}
     */
    moveNode(from_path, to_path) {
        const ptr0 = passStringToWasm0(from_path, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(to_path, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.session_moveNode(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * @param {any} query
     * @param {number | null} [limit]
     * @returns {Promise<any>}
     */
    query(query, limit) {
        const ret = wasm.session_query(this.__wbg_ptr, query, isLikeNone(limit) ? 0x100000001 : (limit) >>> 0);
        return ret;
    }
    /**
     * @param {any} query
     * @returns {Promise<any>}
     */
    queryCount(query) {
        const ret = wasm.session_queryCount(this.__wbg_ptr, query);
        return ret;
    }
    /**
     * @param {any} query
     * @param {number | null} [limit]
     * @returns {Promise<any>}
     */
    queryRecords(query, limit) {
        const ret = wasm.session_queryRecords(this.__wbg_ptr, query, isLikeNone(limit) ? 0x100000001 : (limit) >>> 0);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    get readOnly() {
        const ret = wasm.session_readOnly(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] !== 0;
    }
    /**
     * @returns {Promise<any>}
     */
    rebase() {
        const ret = wasm.session_rebase(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} from
     * @param {string} to
     * @returns {Promise<any>}
     */
    renameIndex(from, to) {
        const ptr0 = passStringToWasm0(from, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(to, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.session_renameIndex(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * @returns {string}
     */
    get snapshotId() {
        let deferred2_0;
        let deferred2_1;
        try {
            const ret = wasm.session_snapshotId(this.__wbg_ptr);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free_command_export(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * @returns {Promise<any>}
     */
    status() {
        const ret = wasm.session_status(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Store}
     */
    get store() {
        const ret = wasm.session_store(this.__wbg_ptr);
        return Store.__wrap(ret);
    }
}
if (Symbol.dispose) Session.prototype[Symbol.dispose] = Session.prototype.free;

export class Storage {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(Storage.prototype);
        obj.__wbg_ptr = ptr;
        StorageFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StorageFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_storage_free(ptr, 0);
    }
    /**
     * Create a Storage backed by a JS object implementing the StorageBackend
     * interface. Its methods are called error-first, `(null, args)`, like the
     * napi build's, so the same backend works in both.
     * @param {any} backend
     * @returns {Storage}
     */
    static newCustom(backend) {
        const ret = wasm.storage_newCustom(backend);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return Storage.__wrap(ret[0]);
    }
    /**
     * @returns {Promise<any>}
     */
    static newInMemory() {
        const ret = wasm.storage_newInMemory();
        return ret;
    }
}
if (Symbol.dispose) Storage.prototype[Symbol.dispose] = Storage.prototype.free;

export class Store {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(Store.prototype);
        obj.__wbg_ptr = ptr;
        StoreFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StoreFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_store_free(ptr, 0);
    }
    /**
     * @returns {Promise<any>}
     */
    clear() {
        const ret = wasm.store_clear(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} key
     * @returns {Promise<any>}
     */
    delete(key) {
        const ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_delete(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} prefix
     * @returns {Promise<any>}
     */
    deleteDir(prefix) {
        const ptr0 = passStringToWasm0(prefix, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_deleteDir(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} key
     * @returns {Promise<any>}
     */
    exists(key) {
        const ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_exists(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} key
     * @returns {Promise<any>}
     */
    get(key) {
        const ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_get(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Fetch a byte range from a key, given zarrita's RangeQuery:
     * `{ offset, length }` or `{ suffixLength }`.
     * @param {string} key
     * @param {any} range
     * @returns {Promise<any>}
     */
    getRange(key, range) {
        const ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_getRange(this.__wbg_ptr, ptr0, len0, range);
        return ret;
    }
    /**
     * @param {string} key
     * @returns {Promise<any>}
     */
    getsize(key) {
        const ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_getsize(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} prefix
     * @returns {Promise<any>}
     */
    getsizePrefix(prefix) {
        const ptr0 = passStringToWasm0(prefix, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_getsizePrefix(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} prefix
     * @returns {Promise<any>}
     */
    isEmpty(prefix) {
        const ptr0 = passStringToWasm0(prefix, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_isEmpty(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @returns {Promise<any>}
     */
    list() {
        const ret = wasm.store_list(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} prefix
     * @returns {Promise<any>}
     */
    listDir(prefix) {
        const ptr0 = passStringToWasm0(prefix, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_listDir(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} prefix
     * @returns {Promise<any>}
     */
    listPrefix(prefix) {
        const ptr0 = passStringToWasm0(prefix, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.store_listPrefix(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * A promise, like the napi build's async getter.
     * @returns {Promise<any>}
     */
    get readOnly() {
        const ret = wasm.store_readOnly(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Session}
     */
    get session() {
        const ret = wasm.store_session(this.__wbg_ptr);
        return Session.__wrap(ret);
    }
    /**
     * @param {string} key
     * @param {Uint8Array} value
     * @returns {Promise<any>}
     */
    set(key, value) {
        const ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(value, wasm.__wbindgen_malloc_command_export);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.store_set(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * @param {string} key
     * @param {Uint8Array} value
     * @returns {Promise<any>}
     */
    setIfNotExists(key, value) {
        const ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(value, wasm.__wbindgen_malloc_command_export);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.store_setIfNotExists(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    get supportsDeletes() {
        const ret = wasm.store_supportsDeletes(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    get supportsListing() {
        const ret = wasm.store_supportsListing(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    get supportsWrites() {
        const ret = wasm.store_supportsWrites(this.__wbg_ptr);
        return ret !== 0;
    }
}
if (Symbol.dispose) Store.prototype[Symbol.dispose] = Store.prototype.free;

/**
 * One array's changed chunk coordinates, read as iterated with `for await`.
 */
export class UpdatedChunks {
    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(UpdatedChunks.prototype);
        obj.__wbg_ptr = ptr;
        UpdatedChunksFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        UpdatedChunksFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_updatedchunks_free(ptr, 0);
    }
    /**
     * @returns {Promise<any>}
     */
    next() {
        const ret = wasm.updatedchunks_next(this.__wbg_ptr);
        return ret;
    }
    /**
     * Ends the iteration: `break` out of `for await`.
     * @returns {Promise<any>}
     */
    return() {
        const ret = wasm.updatedchunks_return(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) UpdatedChunks.prototype[Symbol.dispose] = UpdatedChunks.prototype.free;

/**
 * Report panics on the console. Without this a panic surfaces only as
 * `RuntimeError: unreachable`, with no message.
 */
export function start() {
    wasm.start();
}

function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_83742b46f01ce22d: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_Number_a5a435bd7bbec835: function(arg0) {
            const ret = Number(arg0);
            return ret;
        },
        __wbg_String_8564e559799eccda: function(arg0, arg1) {
            const ret = String(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_bigint_get_as_i64_447a76b5c6ef7bda: function(arg0, arg1) {
            const v = arg1;
            const ret = typeof(v) === 'bigint' ? v : undefined;
            getDataViewMemory0().setBigInt64(arg0 + 8 * 1, isLikeNone(ret) ? BigInt(0) : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_boolean_get_c0f3f60bac5a78d1: function(arg0) {
            const v = arg0;
            const ret = typeof(v) === 'boolean' ? v : undefined;
            return isLikeNone(ret) ? 0xFFFFFF : ret ? 1 : 0;
        },
        __wbg___wbindgen_debug_string_5398f5bb970e0daa: function(arg0, arg1) {
            const ret = debugString(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_in_41dbb8413020e076: function(arg0, arg1) {
            const ret = arg0 in arg1;
            return ret;
        },
        __wbg___wbindgen_is_bigint_e2141d4f045b7eda: function(arg0) {
            const ret = typeof(arg0) === 'bigint';
            return ret;
        },
        __wbg___wbindgen_is_function_3c846841762788c1: function(arg0) {
            const ret = typeof(arg0) === 'function';
            return ret;
        },
        __wbg___wbindgen_is_null_0b605fc6b167c56f: function(arg0) {
            const ret = arg0 === null;
            return ret;
        },
        __wbg___wbindgen_is_object_781bc9f159099513: function(arg0) {
            const val = arg0;
            const ret = typeof(val) === 'object' && val !== null;
            return ret;
        },
        __wbg___wbindgen_is_string_7ef6b97b02428fae: function(arg0) {
            const ret = typeof(arg0) === 'string';
            return ret;
        },
        __wbg___wbindgen_is_undefined_52709e72fb9f179c: function(arg0) {
            const ret = arg0 === undefined;
            return ret;
        },
        __wbg___wbindgen_jsval_eq_ee31bfad3e536463: function(arg0, arg1) {
            const ret = arg0 === arg1;
            return ret;
        },
        __wbg___wbindgen_jsval_loose_eq_5bcc3bed3c69e72b: function(arg0, arg1) {
            const ret = arg0 == arg1;
            return ret;
        },
        __wbg___wbindgen_number_get_34bb9d9dcfa21373: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'number' ? obj : undefined;
            getDataViewMemory0().setFloat64(arg0 + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_string_get_395e606bd0ee4427: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'string' ? obj : undefined;
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc_command_export, wasm.__wbindgen_realloc_command_export);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_throw_6ddd609b62940d55: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg__wbg_cb_unref_6b5b6b8576d35cb1: function(arg0) {
            arg0._wbg_cb_unref();
        },
        __wbg_call_2d781c1f4d5c0ef8: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = arg0.call(arg1, arg2);
            return ret;
        }, arguments); },
        __wbg_call_dcc2662fa17a72cf: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = arg0.call(arg1, arg2, arg3);
            return ret;
        }, arguments); },
        __wbg_call_e133b57c9155d22c: function() { return handleError(function (arg0, arg1) {
            const ret = arg0.call(arg1);
            return ret;
        }, arguments); },
        __wbg_clearTimeout_113b1cde814ec762: function(arg0) {
            const ret = clearTimeout(arg0);
            return ret;
        },
        __wbg_diff_new: function(arg0) {
            const ret = Diff.__wrap(arg0);
            return ret;
        },
        __wbg_done_08ce71ee07e3bd17: function(arg0) {
            const ret = arg0.done;
            return ret;
        },
        __wbg_entries_e8a20ff8c9757101: function(arg0) {
            const ret = Object.entries(arg0);
            return ret;
        },
        __wbg_error_f7cda5996011faf9: function(arg0, arg1) {
            console.error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_getRandomValues_76dfc69825c9c552: function() { return handleError(function (arg0, arg1) {
            globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
        }, arguments); },
        __wbg_getRandomValues_b27054d2f2ec8f69: function() { return handleError(function (arg0, arg1) {
            globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
        }, arguments); },
        __wbg_getTime_1dad7b5386ddd2d9: function(arg0) {
            const ret = arg0.getTime();
            return ret;
        },
        __wbg_get_326e41e095fb2575: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_get_3ef1eba1850ade27: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_get_a8ee5c45dabc1b3b: function(arg0, arg1) {
            const ret = arg0[arg1 >>> 0];
            return ret;
        },
        __wbg_get_unchecked_329cfe50afab7352: function(arg0, arg1) {
            const ret = arg0[arg1 >>> 0];
            return ret;
        },
        __wbg_get_with_ref_key_6412cf3094599694: function(arg0, arg1) {
            const ret = arg0[arg1];
            return ret;
        },
        __wbg_instanceof_ArrayBuffer_101e2bf31071a9f6: function(arg0) {
            let result;
            try {
                result = arg0 instanceof ArrayBuffer;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Date_99b770f6ee1d16dd: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Date;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Error_4691a5b466e32a80: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Error;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Map_f194b366846aca0c: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Map;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Uint8Array_740438561a5b956d: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Uint8Array;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_isArray_33b91feb269ff46e: function(arg0) {
            const ret = Array.isArray(arg0);
            return ret;
        },
        __wbg_isSafeInteger_ecd6a7f9c3e053cd: function(arg0) {
            const ret = Number.isSafeInteger(arg0);
            return ret;
        },
        __wbg_iterator_d8f549ec8fb061b1: function() {
            const ret = Symbol.iterator;
            return ret;
        },
        __wbg_length_b3416cf66a5452c8: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_length_ea16607d7b61445b: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_message_00d63f20c41713dd: function(arg0) {
            const ret = arg0.message;
            return ret;
        },
        __wbg_new_0_1dcafdf5e786e876: function() {
            const ret = new Date();
            return ret;
        },
        __wbg_new_49d5571bd3f0c4d4: function() {
            const ret = new Map();
            return ret;
        },
        __wbg_new_5f486cdf45a04d78: function(arg0) {
            const ret = new Uint8Array(arg0);
            return ret;
        },
        __wbg_new_a70fbab9066b301f: function() {
            const ret = new Array();
            return ret;
        },
        __wbg_new_ab79df5bd7c26067: function() {
            const ret = new Object();
            return ret;
        },
        __wbg_new_d15cb560a6a0e5f0: function(arg0, arg1) {
            const ret = new Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_new_from_slice_22da9388ac046e50: function(arg0, arg1) {
            const ret = new Uint8Array(getArrayU8FromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_new_typed_aaaeaf29cf802876: function(arg0, arg1) {
            try {
                var state0 = {a: arg0, b: arg1};
                var cb0 = (arg0, arg1) => {
                    const a = state0.a;
                    state0.a = 0;
                    try {
                        return wasm_bindgen_a11fba6080c93852___convert__closures_____invoke___js_sys_80d44bbb70f21a82___Function_fn_wasm_bindgen_a11fba6080c93852___JsValue_____wasm_bindgen_a11fba6080c93852___sys__Undefined___js_sys_80d44bbb70f21a82___Function_fn_wasm_bindgen_a11fba6080c93852___JsValue_____wasm_bindgen_a11fba6080c93852___sys__Undefined_______true_(a, state0.b, arg0, arg1);
                    } finally {
                        state0.a = a;
                    }
                };
                const ret = new Promise(cb0);
                return ret;
            } finally {
                state0.a = state0.b = 0;
            }
        },
        __wbg_next_11b99ee6237339e3: function() { return handleError(function (arg0) {
            const ret = arg0.next();
            return ret;
        }, arguments); },
        __wbg_next_e01a967809d1aa68: function(arg0) {
            const ret = arg0.next;
            return ret;
        },
        __wbg_prototypesetcall_d62e5099504357e6: function(arg0, arg1, arg2) {
            Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
        },
        __wbg_queueMicrotask_0c399741342fb10f: function(arg0) {
            const ret = arg0.queueMicrotask;
            return ret;
        },
        __wbg_queueMicrotask_a082d78ce798393e: function(arg0) {
            queueMicrotask(arg0);
        },
        __wbg_repository_new: function(arg0) {
            const ret = Repository.__wrap(arg0);
            return ret;
        },
        __wbg_resolve_ae8d83246e5bcc12: function(arg0) {
            const ret = Promise.resolve(arg0);
            return ret;
        },
        __wbg_session_new: function(arg0) {
            const ret = Session.__wrap(arg0);
            return ret;
        },
        __wbg_setTimeout_ef24d2fc3ad97385: function() { return handleError(function (arg0, arg1) {
            const ret = setTimeout(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_set_282384002438957f: function(arg0, arg1, arg2) {
            arg0[arg1 >>> 0] = arg2;
        },
        __wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
            arg0[arg1] = arg2;
        },
        __wbg_set_bf7251625df30a02: function(arg0, arg1, arg2) {
            const ret = arg0.set(arg1, arg2);
            return ret;
        },
        __wbg_static_accessor_GLOBAL_8adb955bd33fac2f: function() {
            const ret = typeof global === 'undefined' ? null : global;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_GLOBAL_THIS_ad356e0db91c7913: function() {
            const ret = typeof globalThis === 'undefined' ? null : globalThis;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_SELF_f207c857566db248: function() {
            const ret = typeof self === 'undefined' ? null : self;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_WINDOW_bb9f1ba69d61b386: function() {
            const ret = typeof window === 'undefined' ? null : window;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_storage_new: function(arg0) {
            const ret = Storage.__wrap(arg0);
            return ret;
        },
        __wbg_stringify_5ae93966a84901ac: function() { return handleError(function (arg0) {
            const ret = JSON.stringify(arg0);
            return ret;
        }, arguments); },
        __wbg_then_098abe61755d12f6: function(arg0, arg1) {
            const ret = arg0.then(arg1);
            return ret;
        },
        __wbg_then_9e335f6dd892bc11: function(arg0, arg1, arg2) {
            const ret = arg0.then(arg1, arg2);
            return ret;
        },
        __wbg_value_21fc78aab0322612: function(arg0) {
            const ret = arg0.value;
            return ret;
        },
        __wbindgen_cast_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { dtor_idx: 179, function: Function { arguments: [], shim_idx: 180, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
            const ret = makeMutClosure(arg0, arg1, wasm.wasm_bindgen_a11fba6080c93852___closure__destroy___dyn_core_9b3796e30d99ddb7___ops__function__FnMut_____Output_______, wasm_bindgen_a11fba6080c93852___convert__closures_____invoke_______true_);
            return ret;
        },
        __wbindgen_cast_0000000000000002: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { dtor_idx: 4943, function: Function { arguments: [Externref], shim_idx: 4944, ret: Result(Unit), inner_ret: Some(Result(Unit)) }, mutable: true }) -> Externref`.
            const ret = makeMutClosure(arg0, arg1, wasm.wasm_bindgen_a11fba6080c93852___closure__destroy___dyn_core_9b3796e30d99ddb7___ops__function__FnMut__wasm_bindgen_a11fba6080c93852___JsValue____Output___core_9b3796e30d99ddb7___result__Result_____wasm_bindgen_a11fba6080c93852___JsError___, wasm_bindgen_a11fba6080c93852___convert__closures_____invoke___wasm_bindgen_a11fba6080c93852___JsValue__core_9b3796e30d99ddb7___result__Result_____wasm_bindgen_a11fba6080c93852___JsError___true__1_);
            return ret;
        },
        __wbindgen_cast_0000000000000003: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_cast_0000000000000004: function(arg0) {
            // Cast intrinsic for `I64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_cast_0000000000000005: function(arg0, arg1) {
            // Cast intrinsic for `Ref(Slice(U8)) -> NamedExternref("Uint8Array")`.
            const ret = getArrayU8FromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_cast_0000000000000006: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_cast_0000000000000007: function(arg0) {
            // Cast intrinsic for `U64 -> Externref`.
            const ret = BigInt.asUintN(64, arg0);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./icechunk_js_bg.js": import0,
    };
}

function wasm_bindgen_a11fba6080c93852___convert__closures_____invoke_______true_(arg0, arg1) {
    wasm.wasm_bindgen_a11fba6080c93852___convert__closures_____invoke_______true_(arg0, arg1);
}

function wasm_bindgen_a11fba6080c93852___convert__closures_____invoke___wasm_bindgen_a11fba6080c93852___JsValue__core_9b3796e30d99ddb7___result__Result_____wasm_bindgen_a11fba6080c93852___JsError___true__1_(arg0, arg1, arg2) {
    const ret = wasm.wasm_bindgen_a11fba6080c93852___convert__closures_____invoke___wasm_bindgen_a11fba6080c93852___JsValue__core_9b3796e30d99ddb7___result__Result_____wasm_bindgen_a11fba6080c93852___JsError___true__1_(arg0, arg1, arg2);
    if (ret[1]) {
        throw takeFromExternrefTable0(ret[0]);
    }
}

function wasm_bindgen_a11fba6080c93852___convert__closures_____invoke___js_sys_80d44bbb70f21a82___Function_fn_wasm_bindgen_a11fba6080c93852___JsValue_____wasm_bindgen_a11fba6080c93852___sys__Undefined___js_sys_80d44bbb70f21a82___Function_fn_wasm_bindgen_a11fba6080c93852___JsValue_____wasm_bindgen_a11fba6080c93852___sys__Undefined_______true_(arg0, arg1, arg2, arg3) {
    wasm.wasm_bindgen_a11fba6080c93852___convert__closures_____invoke___js_sys_80d44bbb70f21a82___Function_fn_wasm_bindgen_a11fba6080c93852___JsValue_____wasm_bindgen_a11fba6080c93852___sys__Undefined___js_sys_80d44bbb70f21a82___Function_fn_wasm_bindgen_a11fba6080c93852___JsValue_____wasm_bindgen_a11fba6080c93852___sys__Undefined_______true_(arg0, arg1, arg2, arg3);
}

const DiffFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_diff_free(ptr >>> 0, 1));
const RepositoryFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_repository_free(ptr >>> 0, 1));
const SessionFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_session_free(ptr >>> 0, 1));
const StorageFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_storage_free(ptr >>> 0, 1));
const StoreFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_store_free(ptr >>> 0, 1));
const UpdatedChunksFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_updatedchunks_free(ptr >>> 0, 1));

function addToExternrefTable0(obj) {
    const idx = wasm.__externref_table_alloc_command_export();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
}

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

const CLOSURE_DTORS = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(state => state.dtor(state.a, state.b));

function debugString(val) {
    // primitive types
    const type = typeof val;
    if (type == 'number' || type == 'boolean' || val == null) {
        return  `${val}`;
    }
    if (type == 'string') {
        return `"${val}"`;
    }
    if (type == 'symbol') {
        const description = val.description;
        if (description == null) {
            return 'Symbol';
        } else {
            return `Symbol(${description})`;
        }
    }
    if (type == 'function') {
        const name = val.name;
        if (typeof name == 'string' && name.length > 0) {
            return `Function(${name})`;
        } else {
            return 'Function';
        }
    }
    // objects
    if (Array.isArray(val)) {
        const length = val.length;
        let debug = '[';
        if (length > 0) {
            debug += debugString(val[0]);
        }
        for(let i = 1; i < length; i++) {
            debug += ', ' + debugString(val[i]);
        }
        debug += ']';
        return debug;
    }
    // Test for built-in
    const builtInMatches = /\[object ([^\]]+)\]/.exec(toString.call(val));
    let className;
    if (builtInMatches && builtInMatches.length > 1) {
        className = builtInMatches[1];
    } else {
        // Failed to match the standard '[object ClassName]'
        return toString.call(val);
    }
    if (className == 'Object') {
        // we're a user defined class or Object
        // JSON.stringify avoids problems with cycles, and is generally much
        // easier than looping through ownProperties of `val`.
        try {
            return 'Object(' + JSON.stringify(val) + ')';
        } catch (_) {
            return 'Object';
        }
    }
    // errors
    if (val instanceof Error) {
        return `${val.name}: ${val.message}\n${val.stack}`;
    }
    // TODO we could test for more things here, like `Set`s and `Map`s.
    return className;
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(ptr, len);
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        const idx = addToExternrefTable0(e);
        wasm.__wbindgen_exn_store_command_export(idx);
    }
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function makeMutClosure(arg0, arg1, dtor, f) {
    const state = { a: arg0, b: arg1, cnt: 1, dtor };
    const real = (...args) => {

        // First up with a closure we increment the internal reference
        // count. This ensures that the Rust closure environment won't
        // be deallocated while we're invoking it.
        state.cnt++;
        const a = state.a;
        state.a = 0;
        try {
            return f(a, state.b, ...args);
        } finally {
            state.a = a;
            real._wbg_cb_unref();
        }
    };
    real._wbg_cb_unref = () => {
        if (--state.cnt === 0) {
            state.dtor(state.a, state.b);
            state.a = 0;
            CLOSURE_DTORS.unregister(state);
        }
    };
    CLOSURE_DTORS.register(real, state, state);
    return real;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc_command_export(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasm;
function __wbg_finalize_init(instance, module) {
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = module.ok && expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('icechunk_js_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
