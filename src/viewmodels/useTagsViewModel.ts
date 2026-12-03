import { useCallback, useState } from "react";
import { Alert } from "react-native";

import { useFinance } from "@/src/contexts/FinanceContext";
import type { FinanceCategory, FinanceType, ItemFinance } from "@/src/models/Finance";
import { parseLocalizedNumber } from "@/src/utils/parseLocalizedNumber";

interface TagTarget {
  type: FinanceType;
  name: string;
}

interface TagValueTarget {
  type: FinanceType;
  name: string;
}

/**
 * ViewModel do gerenciamento de tags.
 * Controla modais, edição, exclusão e a lista de categorias.
 */
export function useTagsViewModel() {
  const {
    tagsEarn,
    tagsInvestments,
    tagsLost,
    itemsEarn,
    itemsInvestments,
    itemsLost,
    renameTag,
    deleteTag,
    updateItem,
  } = useFinance();

  const [selectedCategory, setSelectedCategory] = useState<FinanceCategory | null>(
    null,
  );
  const [editingTag, setEditingTag] = useState<TagTarget | null>(null);
  const [deletingTag, setDeletingTag] = useState<TagTarget | null>(null);
  const [tagName, setTagName] = useState("");
  const [valueTag, setValueTag] = useState<TagValueTarget | null>(null);
  const [valueInputs, setValueInputs] = useState<Record<string, string>>({});

  const categories: FinanceCategory[] = [
    {
      type: "earn",
      title: "Ganhos",
      description: "Entradas e receitas",
      tags: tagsEarn,
    },
    {
      type: "lost",
      title: "Gastos",
      description: "Despesas e saídas",
      tags: tagsLost,
    },
    {
      type: "investment",
      title: "Investimentos",
      description: "Aplicações e retornos",
      tags: tagsInvestments,
    },
  ];

  const closeModal = useCallback(() => {
    setSelectedCategory(null);
    setEditingTag(null);
    setDeletingTag(null);
    setTagName("");
  }, []);

  const closeActionModal = useCallback(() => {
    setEditingTag(null);
    setDeletingTag(null);
    setTagName("");
  }, []);

  const openCategory = useCallback((category: FinanceCategory) => {
    setSelectedCategory(category);
  }, []);

  const openEdit = useCallback((type: FinanceType, name: string) => {
    setEditingTag({ type, name });
    setTagName(name);
  }, []);

  const openDelete = useCallback((type: FinanceType, name: string) => {
    setDeletingTag({ type, name });
    setTagName("");
  }, []);

  const openValues = useCallback((type: FinanceType, name: string) => {
    const items =
      type === "earn" ? itemsEarn : type === "investment" ? itemsInvestments : itemsLost;
    const matchingItems = items.filter((item) => item.tag === name);
    setValueTag({ type, name });
    setValueInputs(
      Object.fromEntries(
        matchingItems.map((item) => [item.id, String(item.value)]),
      ),
    );
  }, [itemsEarn, itemsInvestments, itemsLost]);

  const closeValues = useCallback(() => {
    setValueTag(null);
    setValueInputs({});
  }, []);

  const setValueInput = useCallback((itemId: string, value: string) => {
    setValueInputs((prev) => ({ ...prev, [itemId]: value }));
  }, []);

  const handleRename = useCallback(async () => {
    const nextName = tagName.trim();

    if (!nextName) {
      Alert.alert("Atenção", "Informe um nome para a tag.");
      return;
    }

    if (editingTag) {
      await renameTag(editingTag.type, editingTag.name, nextName);
      setEditingTag(null);
      setTagName("");
    }
  }, [editingTag, renameTag, tagName]);

  const handleDelete = useCallback(async () => {
    if (!deletingTag || tagName.trim() !== deletingTag.name) {
      Alert.alert(
        "Nome incorreto",
        "Digite exatamente o nome da tag para confirmar.",
      );
      return;
    }

    await deleteTag(deletingTag.type, deletingTag.name);
    closeModal();
  }, [closeModal, deleteTag, deletingTag, tagName]);

  const handleSaveValues = useCallback(async () => {
    if (!valueTag) return;

    const items =
      valueTag.type === "earn"
        ? itemsEarn
        : valueTag.type === "investment"
          ? itemsInvestments
          : itemsLost;
    const matchingItems = items.filter((item) => item.tag === valueTag.name);

    for (const item of matchingItems) {
      const rawValue = valueInputs[item.id] ?? "";
      const numericValue = parseLocalizedNumber(rawValue);
      if (!Number.isFinite(numericValue) || numericValue < 0) {
        Alert.alert("Atenção", "Informe valores válidos para todos os meses.");
        return;
      }
      await updateItem(valueTag.type, item.id, numericValue);
    }

    closeValues();
  }, [closeValues, itemsEarn, itemsInvestments, itemsLost, updateItem, valueInputs, valueTag]);

  const handleSaveValue = useCallback(async (item: ItemFinance) => {
    if (!valueTag) return;

    const numericValue = parseLocalizedNumber(valueInputs[item.id] ?? "");
    if (!Number.isFinite(numericValue) || numericValue < 0) {
      Alert.alert("Atenção", "Informe um valor válido.");
      return;
    }

    await updateItem(valueTag.type, item.id, numericValue);
  }, [updateItem, valueInputs, valueTag]);

  const valueItems: ItemFinance[] = valueTag
    ? (valueTag.type === "earn"
        ? itemsEarn
        : valueTag.type === "investment"
          ? itemsInvestments
          : itemsLost
      ).filter((item) => item.tag === valueTag.name)
        .sort((a, b) =>
          a.year === b.year
            ? a.month.localeCompare(b.month, "pt-BR")
            : a.year - b.year,
        )
    : [];

  return {
    categories,
    selectedCategory,
    editingTag,
    deletingTag,
    tagName,
    setTagName,
    closeModal,
    closeActionModal,
    openCategory,
    openEdit,
    openDelete,
    handleRename,
    handleDelete,
    openValues,
    closeValues,
    setValueInput,
    handleSaveValues,
    handleSaveValue,
    valueTag,
    valueItems,
    valueInputs,
  };
}
