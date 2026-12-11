import { useCallback, useEffect, useState } from "react";
import {
  Check,
  FolderPlus,
  Loader2,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api";

export default function CategoryManagerModal({
  open,
  onClose,
  categories,
  onCategoriesUpdated,
}) {
  const [selectedCategory, setSelectedCategory] = useState("");
  const [words, setWords] = useState([]);
  const [loadingWords, setLoadingWords] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // New category form
  const [showNewCatForm, setShowNewCatForm] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatWords, setNewCatWords] = useState("");

  // Rename category inline
  const [renamingCat, setRenamingCat] = useState(false);
  const [renameCatValue, setRenameCatValue] = useState("");

  // New word form
  const [newWord, setNewWord] = useState("");

  // Edit word inline
  const [editingWordId, setEditingWordId] = useState(null);
  const [editingWordValue, setEditingWordValue] = useState("");

  useEffect(() => {
    if (!open) return;
    if (
      categories.length > 0 &&
      (!selectedCategory || !categories.some((c) => c.name === selectedCategory))
    ) {
      setSelectedCategory(categories[0].name);
    }
  }, [open, categories, selectedCategory]);

  const loadWords = useCallback(async (catName) => {
    if (!catName) {
      setWords([]);
      return;
    }
    setLoadingWords(true);
    try {
      const data = await api.getWords(catName);
      setWords(data.words || []);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setLoadingWords(false);
    }
  }, []);

  useEffect(() => {
    if (open && selectedCategory) {
      loadWords(selectedCategory);
      setRenamingCat(false);
      setEditingWordId(null);
      setSearchQuery("");
    }
  }, [open, selectedCategory, loadWords]);

  if (!open) return null;

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    const name = newCatName.trim();
    const parsedWords = newCatWords
      .split(/[\n,;]+/)
      .map((w) => w.trim())
      .filter(Boolean);

    if (!name || parsedWords.length === 0) {
      setLocalError("Podaj nazwę kategorii oraz przynajmniej jedno hasło.");
      return;
    }

    setBusy(true);
    setLocalError("");
    try {
      await api.createCategory(name, parsedWords);
      await onCategoriesUpdated();
      setSelectedCategory(name);
      setNewCatName("");
      setNewCatWords("");
      setShowNewCatForm(false);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRenameCategory = async (e) => {
    e.preventDefault();
    const trimmed = renameCatValue.trim();
    if (!trimmed || trimmed === selectedCategory) {
      setRenamingCat(false);
      return;
    }
    setBusy(true);
    setLocalError("");
    try {
      await api.renameCategory(selectedCategory, trimmed);
      await onCategoriesUpdated();
      setSelectedCategory(trimmed);
      setRenamingCat(false);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!selectedCategory) return;
    if (
      !window.confirm(
        `Czy na pewno chcesz usunąć kategorię „${selectedCategory}” wraz ze wszystkimi jej hasłami?`
      )
    ) {
      return;
    }
    setBusy(true);
    setLocalError("");
    try {
      await api.deleteCategory(selectedCategory);
      await onCategoriesUpdated();
      setSelectedCategory("");
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddWord = async (e) => {
    e.preventDefault();
    const trimmed = newWord.trim();
    if (!trimmed || !selectedCategory) return;
    setBusy(true);
    setLocalError("");
    try {
      await api.addWord(selectedCategory, trimmed);
      setNewWord("");
      await Promise.all([loadWords(selectedCategory), onCategoriesUpdated()]);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWordEdit = async (wordId) => {
    const trimmed = editingWordValue.trim();
    if (!trimmed) return;
    setBusy(true);
    setLocalError("");
    try {
      await api.updateWord(wordId, trimmed, selectedCategory);
      setEditingWordId(null);
      await loadWords(selectedCategory);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWord = async (wordId) => {
    setBusy(true);
    setLocalError("");
    try {
      await api.deleteWord(wordId);
      await Promise.all([loadWords(selectedCategory), onCategoriesUpdated()]);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const filteredWords = words.filter((w) =>
    w.word.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="glass-card w-full max-w-2xl max-h-[88vh] rounded-3xl flex flex-col overflow-hidden border-cyan-400/25">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Tag className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display text-xl font-bold text-white">
              Kategorie i hasła
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition"
            aria-label="Zamknij"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {localError && (
            <div className="rounded-xl p-3 bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2">
              <span>{localError}</span>
              <button
                type="button"
                onClick={() => setLocalError("")}
                className="text-rose-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                Wybierz kategorię
              </span>
              <button
                type="button"
                onClick={() => setShowNewCatForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition"
              >
                <FolderPlus className="w-4 h-4" />
                {showNewCatForm ? "Anuluj" : "Nowa kategoria"}
              </button>
            </div>

            {showNewCatForm && (
              <form
                onSubmit={handleCreateCategory}
                className="p-4 rounded-2xl bg-slate-950/75 border border-cyan-400/30 space-y-3"
              >
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Nazwa nowej kategorii (np. Muzyka)"
                  maxLength={60}
                  className="glass-input w-full text-sm"
                />
                <textarea
                  rows={2}
                  value={newCatWords}
                  onChange={(e) => setNewCatWords(e.target.value)}
                  placeholder="Hasła startowe oddzielone przecinkiem lub nową linią (np. Gitara, Chopin, Festiwal)"
                  className="glass-input w-full text-sm resize-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-primary w-full py-2.5 text-sm"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  Utwórz kategorię
                </button>
              </form>
            )}

            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = cat.name === selectedCategory;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      active
                        ? "bg-gradient-to-r from-violet-600/80 to-cyan-500/80 border-cyan-300/60 text-white shadow-[0_0_14px_rgba(34,211,238,0.25)]"
                        : "bg-slate-950/60 border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {cat.name}{" "}
                    <span className="opacity-75">({cat.count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedCategory && (
            <div className="pt-4 border-t border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {renamingCat ? (
                  <form
                    onSubmit={handleRenameCategory}
                    className="flex items-center gap-2 flex-1"
                  >
                    <input
                      type="text"
                      value={renameCatValue}
                      onChange={(e) => setRenameCatValue(e.target.value)}
                      maxLength={60}
                      autoFocus
                      className="glass-input py-1.5 px-3 text-sm flex-1"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingCat(false)}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display font-bold text-lg text-white">
                        {selectedCategory}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setRenameCatValue(selectedCategory);
                          setRenamingCat(true);
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-cyan-300 transition"
                        title="Zmień nazwę kategorii"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busy || categories.length <= 1}
                      onClick={handleDeleteCategory}
                      className="btn-danger py-1.5 px-3 text-xs disabled:opacity-35"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Usuń kategorię
                    </button>
                  </>
                )}
              </div>

              <form onSubmit={handleAddWord} className="flex gap-2">
                <input
                  type="text"
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  placeholder={`Dodaj nowe hasło do „${selectedCategory}”...`}
                  maxLength={80}
                  className="glass-input flex-1 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy || !newWord.trim()}
                  className="btn-primary py-2.5 px-4 text-sm shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Dodaj
                </button>
              </form>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Szukaj hasła..."
                  className="glass-input w-full pl-10 py-2 text-xs"
                />
              </div>

              {loadingWords ? (
                <div className="py-8 flex items-center justify-center text-slate-400 gap-2 text-sm">
                  <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
                  Ładowanie haseł...
                </div>
              ) : filteredWords.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Brak pasujących haseł w tej kategorii.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                  {filteredWords.map((item) => {
                    const isEditing = editingWordId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/65 border border-white/10"
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-1.5 flex-1">
                            <input
                              type="text"
                              value={editingWordValue}
                              onChange={(e) =>
                                setEditingWordValue(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveWordEdit(item.id);
                                }
                              }}
                              autoFocus
                              className="glass-input py-1 px-2 text-xs flex-1"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSaveWordEdit(item.id)}
                              className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingWordId(null)}
                              className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="text-sm text-slate-100 truncate">
                              {item.word}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingWordId(item.id);
                                  setEditingWordValue(item.word);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/5 transition"
                                aria-label={`Edytuj ${item.word}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busy || words.length <= 1}
                                onClick={() => handleDeleteWord(item.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/5 disabled:opacity-30 transition"
                                aria-label={`Usuń ${item.word}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
