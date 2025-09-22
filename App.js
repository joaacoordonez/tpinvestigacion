// App.js
import React, { useEffect, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  Button,
  Alert,
  Modal,
  StyleSheet,
} from "react-native";
import * as FileSystem from "expo-file-system/legacy";

const ROOT = FileSystem.documentDirectory; // directorio privado de la app

function ensureSlash(p) {
  return p.endsWith("/") ? p : p + "/";
}

export default function App() {
  const [currentDir, setCurrentDir] = useState(ensureSlash(ROOT));
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  // UI state
  const [newName, setNewName] = useState("");
  const [editorVisible, setEditorVisible] = useState(false);
  const [editorUri, setEditorUri] = useState(null);
  const [editorText, setEditorText] = useState("");

  useEffect(() => {
    listDirectory(currentDir);
  }, []);

  async function listDirectory(dir) {
    try {
      setLoading(true);
      const dirPath = ensureSlash(dir);
      const names = await FileSystem.readDirectoryAsync(dirPath);
      const raw = await Promise.all(
        names.map(async (name) => {
          const uri = dirPath + name;
          const info = await FileSystem.getInfoAsync(uri, { size: true });
          return {
            name,
            uri,
            exists: info.exists,
            isDirectory: info.isDirectory || false,
            size: info.size || 0,
          };
        })
      );
      // opcional: mostrar ".." para volver atrás (si no estamos en root)
      setItems(raw);
      setCurrentDir(dirPath);
    } catch (e) {
      console.error("listDirectory error", e);
      Alert.alert("Error listando carpeta", String(e));
    } finally {
      setLoading(false);
    }
  }

  function goBack() {
    if (currentDir === ROOT) return; // ya estamos en raíz

    const parts = currentDir.replace(ROOT, "").split("/").filter(Boolean);
    parts.pop();
  
    const parent = parts.length > 0
      ? ROOT + parts.join("/") + "/"
      : ROOT;
  
    listDirectory(parent);
  }
  

  async function createFolder(name) {
    if (!name) return Alert.alert("Poné un nombre para la carpeta");
    try {
      const folderUri = currentDir + name + "/";
      const info = await FileSystem.getInfoAsync(folderUri);
      if (info.exists) return Alert.alert("Ya existe esa carpeta");
      await FileSystem.makeDirectoryAsync(folderUri, { intermediates: true });
      setNewName("");
      listDirectory(currentDir);
    } catch (e) {
      console.error(e);
      Alert.alert("Error creando carpeta", String(e));
    }
  }

  async function createFile(name, content = "") {
    if (!name) return Alert.alert("Poné un nombre para el archivo");
    try {
      const fileUri = currentDir + name;
      await FileSystem.writeAsStringAsync(fileUri, content, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      listDirectory(currentDir);
    } catch (e) {
      console.error(e);
      Alert.alert("Error creando archivo", String(e));
    }
  }

  async function readFile(uri) {
    try {
      const txt = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      return txt;
    } catch (e) {
      console.error("readFile error", e);
      throw e;
    }
  }

  async function deleteEntry(uri) {
    try {
      await FileSystem.deleteAsync(uri, { idempotent: true });
      listDirectory(currentDir);
    } catch (e) {
      console.error("delete error", e);
      Alert.alert("Error eliminando", String(e));
    }
  }

  // Editar / abrir archivo en modal
  async function openEditor(item) {
    if (item.isDirectory) {
      // entrar a la carpeta
      const dirUri = ensureSlash(item.uri);
      listDirectory(dirUri);
      return;
    }
    try {
      const text = await readFile(item.uri);
      setEditorUri(item.uri);
      setEditorText(text);
      setEditorVisible(true);
    } catch (e) {
      Alert.alert("No se pudo leer el archivo", String(e));
    }
  }

  async function saveEditor() {
    try {
      if (!editorUri) return;
      await FileSystem.writeAsStringAsync(editorUri, editorText, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      setEditorVisible(false);
      setEditorUri(null);
      setEditorText("");
      listDirectory(currentDir);
    } catch (e) {
      console.error("saveEditor error", e);
      Alert.alert("Error guardando", String(e));
    }
  }

  const renderItem = ({ item }) => (
    <TouchableOpacity
      style={styles.item}
      onPress={() => openEditor(item)}
      onLongPress={() =>
        Alert.alert(
          "Opciones",
          item.name,
          [
            { text: "Eliminar", onPress: () => deleteEntry(item.uri), style: "destructive" },
            { text: "Cancelar", style: "cancel" },
          ],
          { cancelable: true }
        )
      }
    >
      <Text style={{ fontWeight: item.isDirectory ? "700" : "400" }}>
        {item.isDirectory ? "📁 " : "📄 "}
        {item.name}
      </Text>
      {!item.isDirectory && <Text style={styles.small}>{item.size} bytes</Text>}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Expo FileSystem — Explorador</Text>
        <Text style={styles.subtitle}>{currentDir.replace(FileSystem.documentDirectory, "documentDirectory/")}</Text>
      </View>

      <View style={styles.controls}>
        <Button title="Volver" onPress={goBack} />
        <TextInput
          placeholder="nombre (carpeta o archivo)"
          value={newName}
          onChangeText={setNewName}
          style={styles.input}
        />
        <Button title="Crear carpeta" onPress={() => createFolder(newName)} />
        <Button title="Crear archivo .txt" onPress={() => createFile(newName, "Nuevo archivo creado con expo-file-system")} />
      </View>

      <FlatList
        data={items}
        keyExtractor={(i) => i.uri}
        renderItem={renderItem}
        refreshing={loading}
        onRefresh={() => listDirectory(currentDir)}
        ListEmptyComponent={<Text style={{ textAlign: "center", marginTop: 20 }}>Carpeta vacía</Text>}
      />

      <Modal visible={editorVisible} animationType="slide">
        <SafeAreaView style={{ flex: 1, padding: 12 }}>
          <Text style={{ marginBottom: 8 }}>Editando: {editorUri}</Text>
          <TextInput
            multiline
            value={editorText}
            onChangeText={setEditorText}
            style={{ flex: 1, borderWidth: 1, padding: 8, textAlignVertical: "top" }}
          />
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginVertical: 12 }}>
            <Button title="Guardar" onPress={saveEditor} />
            <Button title="Cerrar" onPress={() => setEditorVisible(false)} />
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  header: { marginBottom: 8 },
  title: { fontSize: 20, fontWeight: "700" },
  subtitle: { color: "#666", fontSize: 12 },
  controls: { marginBottom: 8 },
  input: { borderWidth: 1, padding: 8, marginVertical: 6 },
  item: { padding: 10, borderBottomWidth: 1, borderColor: "#eee", flexDirection: "row", justifyContent: "space-between" },
  small: { color: "#666" },
});
