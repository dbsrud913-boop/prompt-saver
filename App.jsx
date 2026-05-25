import { useState, useCallback, useRef, useEffect } from "react";

const DEFAULT_DB_ID = "83a8600d-7541-42b5-9a05-98f1b2d232c4";
const STORAGE_KEY = "notion_db_id";

const STYLE_OPTIONS = ["사실적", "일러스트", "애니메이션", "수채화", "유화", "픽셀아트", "미니멀", "판타지"];
const TYPE_OPTIONS = ["캐릭터", "배경/풍경", "오브젝트", "추상/개념", "포트레이트", "기타"];
const TOOL_OPTIONS = ["Midjourney", "DALL-E", "Stable Diffusion", "Firefly", "기타"];

const STYLE_COLORS = {
  "사실적": "#3b82f6", "일러스트": "#eab308", "애니메이션": "#a855f7",
  "수채화": "#22c55e", "유화": "#f97316", "픽셀아트": "#ef4444",
  "미니멀": "#6b7280", "판타지": "#ec4899"
};
const TYPE_COLORS = {
  "캐릭터": "#a855f7", "배경/풍경": "#22c55e", "오브젝트": "#f97316",
  "추상/개념": "#3b82f6", "포트레이트": "#ec4899", "기타": "#6b7280"
};
const TOOL_COLORS = {
  "Midjourney": "#3b82f6", "DALL-E": "#22c55e", "Stable Diffusion": "#f97316",
  "Firefly": "#ef4444", "기타": "#6b7280"
};

function extractDbId(input) {
  const urlMatch = input.match(/notion\.so\/(?:[^/]+\/)?([a-f0-9]{32})/i);
  if (urlMatch) {
    const raw = urlMatch[1];
    return `${raw.slice(0,8)}-${raw.slice(8,12)}-${raw.slice(12,16)}-${raw.slice(16,20)}-${raw.slice(20)}`;
  }
  const vMatch = input.match(/([a-f0-9]{32})\?v=/i);
  if (vMatch) {
    const raw = vMatch[1];
    return `${raw.slice(0,8)}-${raw.slice(8,12)}-${raw.slice(12,16)}-${raw.slice(16,20)}-${raw.slice(20)}`;
  }
  const uuidMatch = input.match(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i);
  if (uuidMatch) return uuidMatch[0];
  return null;
}

function autoClassify(prompt) {
  const p = prompt.toLowerCase();
  const styles = [], tools = [];
  let type = "기타";

  if (p.includes("realistic") || p.includes("photorealistic") || p.includes("사실") || p.includes("photo")) styles.push("사실적");
  if (p.includes("illustration") || p.includes("illust") || p.includes("일러스트") || p.includes("cartoon")) styles.push("일러스트");
  if (p.includes("anime") || p.includes("애니") || p.includes("manga")) styles.push("애니메이션");
  if (p.includes("watercolor") || p.includes("수채화")) styles.push("수채화");
  if (p.includes("oil paint") || p.includes("유화")) styles.push("유화");
  if (p.includes("pixel") || p.includes("픽셀")) styles.push("픽셀아트");
  if (p.includes("minimal") || p.includes("미니멀") || p.includes("simple")) styles.push("미니멀");
  if (p.includes("fantasy") || p.includes("판타지") || p.includes("magic") || p.includes("dragon")) styles.push("판타지");

  if (p.includes("character") || p.includes("캐릭터") || p.includes("person") || p.includes("girl") || p.includes("boy") || p.includes("warrior")) type = "캐릭터";
  else if (p.includes("portrait") || p.includes("face") || p.includes("포트레이트") || p.includes("headshot")) type = "포트레이트";
  else if (p.includes("landscape") || p.includes("background") || p.includes("배경") || p.includes("풍경") || p.includes("city") || p.includes("forest") || p.includes("sky")) type = "배경/풍경";
  else if (p.includes("object") || p.includes("오브젝트") || p.includes("item") || p.includes("weapon") || p.includes("sword")) type = "오브젝트";
  else if (p.includes("abstract") || p.includes("추상") || p.includes("concept") || p.includes("개념")) type = "추상/개념";

  if (p.includes("midjourney") || p.includes("--ar") || p.includes("--v ") || p.includes("--style")) tools.push("Midjourney");
  if (p.includes("dall-e") || p.includes("dalle") || p.includes("openai")) tools.push("DALL-E");
  if (p.includes("stable diffusion") || p.includes("sd ") || p.includes("cfg") || p.includes("lora") || p.includes("checkpoint")) tools.push("Stable Diffusion");
  if (p.includes("firefly") || p.includes("adobe")) tools.push("Firefly");

  return { styles: styles.length > 0 ? styles : [], type, tools: tools.length > 0 ? tools : [] };
}

export default function App() {
  // 저장된 DB ID 불러오기 (없으면 기본값)
  const getSavedDbId = () => {
    try { return window.sessionStorage.getItem(STORAGE_KEY) || DEFAULT_DB_ID; } catch { return DEFAULT_DB_ID; }
  };

  const [notionDbId, setNotionDbId] = useState(getSavedDbId);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsInput, setSettingsInput] = useState("");
  const [settingsError, setSettingsError] = useState("");

  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [memo, setMemo] = useState("");
  const [selfMade, setSelfMade] = useState(false);
  const [selectedStyles, setSelectedStyles] = useState([]);
  const [selectedType, setSelectedType] = useState("");
  const [selectedTools, setSelectedTools] = useState([]);
  const [autoResult, setAutoResult] = useState(null);
  const [status, setStatus] = useState("idle");
  const [savedUrl, setSavedUrl] = useState("");
  const [activeTab, setActiveTab] = useState("input");
  const [images, setImages] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const handleSaveSettings = () => {
    setSettingsError("");
    const id = extractDbId(settingsInput.trim());
    if (!id) {
      setSettingsError("올바른 노션 DB 링크를 붙여넣어 주세요 🙏");
      return;
    }
    setNotionDbId(id);
    try { window.sessionStorage.setItem(STORAGE_KEY, id); } catch {}
    setShowSettings(false);
    setSettingsInput("");
  };

  const handleAutoClassify = useCallback(() => {
    if (!prompt.trim()) return;
    setStatus("classifying");
    setTimeout(() => {
      const result = autoClassify(prompt);
      setAutoResult(result);
      setSelectedStyles(result.styles);
      setSelectedType(result.type);
      setSelectedTools(result.tools);
      setStatus("idle");
      setActiveTab("result");
    }, 600);
  }, [prompt]);

  const toggleStyle = (s) => setSelectedStyles(p => p.includes(s) ? p.filter(x => x !== s) : [...p, s]);
  const toggleTool = (t) => setSelectedTools(p => p.includes(t) ? p.filter(x => x !== t) : [...p, t]);

  const addFiles = (files) => {
    const valid = Array.from(files).filter(f => f.type.startsWith("image/")).slice(0, 5 - images.length);
    valid.forEach(file => {
      const reader = new FileReader();
      reader.onload = (e) => {
        setImages(prev => prev.length < 5 ? [...prev, { file, preview: e.target.result, name: file.name }] : prev);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (idx) => setImages(prev => prev.filter((_, i) => i !== idx));

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const handleSave = async () => {
    if (!prompt.trim()) return;
    setStatus("saving");
    const finalTitle = title.trim() || prompt.substring(0, 40) + (prompt.length > 40 ? "..." : "");

    try {
      const saveResponse = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          mcp_servers: [{ type: "url", url: "https://mcp.notion.com/mcp", name: "notion" }],
          system: "You are a Notion assistant. Create a page in the specified database using the notion MCP tool. After creating, return ONLY JSON: {\"success\": true, \"url\": \"<page_url>\"}",
          messages: [{
            role: "user",
            content: `Create a page in Notion database with data_source_id "${notionDbId}".

Page properties:
- 프롬프트 제목: "${finalTitle}"
- 프롬프트 원문: "${prompt.replace(/"/g, '\\"').replace(/\n/g, '\\n')}"
- 유형: "${selectedType || "기타"}"
- 스타일: ${JSON.stringify(selectedStyles)}
- AI 도구: ${JSON.stringify(selectedTools)}
- 메모: "${memo.replace(/"/g, '\\"')}"
- 자체 작성: ${selfMade ? "__YES__" : "__NO__"}

After creating, return JSON: {"success": true, "url": "<page_url>"}`
          }]
        })
      });

      const saveData = await saveResponse.json();
      const saveText = saveData.content?.map(i => i.text || "").join("") || "";
      const urlMatch = saveText.match(/https:\/\/www\.notion\.so\/[a-zA-Z0-9-]+/);
      setSavedUrl(urlMatch ? urlMatch[0] : "https://www.notion.so/" + notionDbId.replace(/-/g, ""));
      setStatus("done");
    } catch (err) {
      console.error(err);
      setStatus("error");
    }
  };

  const handleReset = () => {
    setPrompt(""); setTitle(""); setMemo(""); setSelfMade(false);
    setSelectedStyles([]); setSelectedType(""); setSelectedTools([]);
    setAutoResult(null); setStatus("idle"); setSavedUrl(""); setActiveTab("input"); setImages([]);
  };

  const inputStyle = {
    width: "100%", padding: "10px 14px", background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, color: "#e2e8f0",
    fontSize: 14, outline: "none", boxSizing: "border-box", fontFamily: "inherit"
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 50%, #16213e 100%)",
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      padding: "24px 16px", color: "#e2e8f0"
    }}>
      <div style={{ maxWidth: 680, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 32, position: "relative" }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>🎨</div>
          <h1 style={{
            fontSize: 24, fontWeight: 800, margin: 0,
            background: "linear-gradient(90deg, #818cf8, #c084fc, #f472b6)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent"
          }}>이미지 프롬프트 자동 저장기</h1>
          <p style={{ color: "#94a3b8", margin: "8px 0 0", fontSize: 14 }}>
            프롬프트 입력 → 자동 분류 → 노션 DB 저장 ✨
          </p>
          <button onClick={() => { setShowSettings(s => !s); setSettingsInput(""); setSettingsError(""); }} style={{
            position: "absolute", top: 0, right: 0,
            background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 8, padding: "6px 12px", cursor: "pointer", color: "#64748b", fontSize: 12
          }}>⚙️ DB 설정</button>
        </div>

        {/* 설정 패널 */}
        {showSettings && (
          <div style={{
            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 16, padding: 20, marginBottom: 20
          }}>
            <p style={{ margin: "0 0 4px", fontSize: 13, fontWeight: 700, color: "#818cf8" }}>⚙️ 노션 DB 변경</p>
            <p style={{ margin: "0 0 12px", fontSize: 12, color: "#475569" }}>
              현재 ID: <span style={{ fontFamily: "monospace", color: "#64748b" }}>{notionDbId}</span>
            </p>
            <input
              value={settingsInput}
              onChange={e => { setSettingsInput(e.target.value); setSettingsError(""); }}
              placeholder="새 노션 DB 링크 붙여넣기..."
              style={{ ...inputStyle, marginBottom: 8 }}
            />
            {settingsInput && extractDbId(settingsInput) && (
              <p style={{ fontSize: 12, color: "#6ee7b7", margin: "0 0 10px" }}>
                ✅ 인식된 ID: {extractDbId(settingsInput)}
              </p>
            )}
            {settingsError && <p style={{ fontSize: 13, color: "#f87171", margin: "0 0 10px" }}>⚠️ {settingsError}</p>}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={handleSaveSettings} style={{
                flex: 1, padding: "10px", borderRadius: 10, border: "none", cursor: "pointer",
                background: "linear-gradient(135deg, #818cf8, #a78bfa)",
                color: "#fff", fontSize: 14, fontWeight: 700
              }}>저장</button>
              <button onClick={() => { setShowSettings(false); setSettingsError(""); }} style={{
                padding: "10px 16px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)",
                background: "transparent", color: "#94a3b8", fontSize: 14, cursor: "pointer"
              }}>취소</button>
            </div>
          </div>
        )}

        {/* Done */}
        {status === "done" && (
          <div style={{
            background: "linear-gradient(135deg, #064e3b, #065f46)",
            border: "1px solid #10b981", borderRadius: 16, padding: 24, marginBottom: 24, textAlign: "center"
          }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>✅</div>
            <p style={{ fontSize: 18, fontWeight: 700, margin: "0 0 12px", color: "#6ee7b7" }}>노션에 저장 완료!</p>
            {images.length > 0 && (
              <p style={{ fontSize: 13, color: "#a7f3d0", margin: "0 0 12px" }}>
                💡 참고 이미지 {images.length}장은 노션 페이지에서 직접 추가해주세요
              </p>
            )}
            <a href={savedUrl} target="_blank" rel="noreferrer" style={{
              display: "inline-block", padding: "8px 20px", background: "#10b981",
              color: "#fff", borderRadius: 8, textDecoration: "none", fontSize: 14, fontWeight: 600
            }}>노션에서 보기 →</a>
            <button onClick={handleReset} style={{
              display: "block", margin: "12px auto 0", background: "transparent",
              border: "1px solid #6ee7b7", color: "#6ee7b7", borderRadius: 8,
              padding: "6px 16px", cursor: "pointer", fontSize: 13
            }}>새 프롬프트 저장하기</button>
          </div>
        )}

        {status !== "done" && (
          <div style={{
            background: "rgba(255,255,255,0.04)", backdropFilter: "blur(12px)",
            border: "1px solid rgba(255,255,255,0.08)", borderRadius: 20, overflow: "hidden"
          }}>
            <div style={{ display: "flex", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
              {[["input", "✍️ 입력"], ["result", "🤖 분류 결과"]].map(([key, label]) => (
                <button key={key} onClick={() => setActiveTab(key)} style={{
                  flex: 1, padding: "14px 0", border: "none", cursor: "pointer", fontSize: 14, fontWeight: 600,
                  background: activeTab === key ? "rgba(129,140,248,0.15)" : "transparent",
                  color: activeTab === key ? "#818cf8" : "#64748b",
                  borderBottom: activeTab === key ? "2px solid #818cf8" : "2px solid transparent",
                  transition: "all 0.2s"
                }}>{label}</button>
              ))}
            </div>

            <div style={{ padding: 24 }}>
              {activeTab === "input" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 8 }}>제목 (선택)</label>
                    <input value={title} onChange={e => setTitle(e.target.value)}
                      placeholder="비워두면 프롬프트 앞부분이 제목이 돼요"
                      style={inputStyle} />
                  </div>

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 8 }}>프롬프트 원문 *</label>
                    <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={5}
                      placeholder="A beautiful anime girl with long silver hair standing in a fantasy forest, soft watercolor style, --ar 16:9 --v 6"
                      style={{ ...inputStyle, resize: "vertical" }} />
                  </div>

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 8 }}>
                      참고 이미지 <span style={{ color: "#475569", fontWeight: 400, textTransform: "none" }}>(최대 5장)</span>
                    </label>
                    <div
                      onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      onClick={() => images.length < 5 && fileInputRef.current?.click()}
                      style={{
                        border: `2px dashed ${isDragging ? "#818cf8" : "rgba(255,255,255,0.15)"}`,
                        borderRadius: 12, padding: "20px 16px", textAlign: "center",
                        cursor: images.length < 5 ? "pointer" : "default",
                        background: isDragging ? "rgba(129,140,248,0.08)" : "rgba(255,255,255,0.02)",
                        transition: "all 0.2s", minHeight: 80,
                        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6
                      }}
                    >
                      {images.length === 0 ? (
                        <>
                          <span style={{ fontSize: 28 }}>🖼️</span>
                          <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>클릭하거나 이미지를 드래그해서 올려주세요</p>
                          <p style={{ margin: 0, fontSize: 11, color: "#475569" }}>PNG, JPG, WEBP, GIF 지원</p>
                        </>
                      ) : (
                        <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
                          {images.length < 5 ? "➕ 더 추가하기 (클릭 또는 드래그)" : "✅ 최대 5장 업로드 완료"}
                        </p>
                      )}
                    </div>
                    <input ref={fileInputRef} type="file" accept="image/*" multiple
                      onChange={e => { addFiles(e.target.files); e.target.value = ""; }}
                      style={{ display: "none" }} />
                    {images.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
                        {images.map((img, idx) => (
                          <div key={idx} style={{ position: "relative", width: 80, height: 80 }}>
                            <img src={img.preview} alt={img.name}
                              style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)" }} />
                            <button onClick={() => removeImage(idx)} style={{
                              position: "absolute", top: -6, right: -6, width: 20, height: 20,
                              borderRadius: "50%", background: "#ef4444", border: "none", cursor: "pointer",
                              color: "#fff", fontSize: 11, fontWeight: 700,
                              display: "flex", alignItems: "center", justifyContent: "center", padding: 0
                            }}>✕</button>
                            <div style={{
                              position: "absolute", bottom: 0, left: 0, right: 0,
                              background: "rgba(0,0,0,0.6)", borderRadius: "0 0 8px 8px",
                              padding: "2px 4px", fontSize: 9, color: "#cbd5e1",
                              overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis"
                            }}>{img.name}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 8 }}>메모</label>
                    <input value={memo} onChange={e => setMemo(e.target.value)}
                      placeholder="사용 후기, 변형 아이디어, 참고사항..."
                      style={inputStyle} />
                  </div>

                  <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                    <div onClick={() => setSelfMade(p => !p)} style={{
                      width: 20, height: 20, borderRadius: 5, border: "2px solid",
                      borderColor: selfMade ? "#818cf8" : "rgba(255,255,255,0.2)",
                      background: selfMade ? "#818cf8" : "transparent",
                      display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
                    }}>
                      {selfMade && <span style={{ color: "#fff", fontSize: 12 }}>✓</span>}
                    </div>
                    <span style={{ fontSize: 14, color: "#cbd5e1" }}>내가 직접 작성한 프롬프트</span>
                  </label>

                  <button onClick={handleAutoClassify} disabled={!prompt.trim() || status === "classifying"}
                    style={{
                      width: "100%", padding: "14px", borderRadius: 12, border: "none", cursor: "pointer",
                      background: "linear-gradient(135deg, #818cf8, #a78bfa)",
                      color: "#fff", fontSize: 15, fontWeight: 700,
                      opacity: (!prompt.trim() || status === "classifying") ? 0.5 : 1, transition: "all 0.2s"
                    }}>
                    {status === "classifying" ? "⚙️ 분석 중..." : "🤖 자동 분류하기"}
                  </button>
                </div>
              )}

              {activeTab === "result" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                  {!autoResult ? (
                    <div style={{ textAlign: "center", padding: "40px 20px", color: "#475569" }}>
                      <div style={{ fontSize: 40, marginBottom: 12 }}>🔍</div>
                      <p>먼저 프롬프트를 입력하고<br/>자동 분류하기를 눌러주세요</p>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 10 }}>유형 (단일 선택)</label>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                          {TYPE_OPTIONS.map(t => (
                            <button key={t} onClick={() => setSelectedType(t)} style={{
                              padding: "6px 14px", borderRadius: 20, border: "2px solid",
                              borderColor: selectedType === t ? TYPE_COLORS[t] : "rgba(255,255,255,0.1)",
                              background: selectedType === t ? TYPE_COLORS[t] + "33" : "transparent",
                              color: selectedType === t ? TYPE_COLORS[t] : "#94a3b8",
                              fontSize: 13, fontWeight: 600, cursor: "pointer", transition: "all 0.15s"
                            }}>{t}</button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 10 }}>스타일 (복수 선택)</label>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                          {STYLE_OPTIONS.map(s => (
                            <button key={s} onClick={() => toggleStyle(s)} style={{
                              padding: "6px 14px", borderRadius: 20, border: "2px solid",
                              borderColor: selectedStyles.includes(s) ? STYLE_COLORS[s] : "rgba(255,255,255,0.1)",
                              background: selectedStyles.includes(s) ? STYLE_COLORS[s] + "33" : "transparent",
                              color: selectedStyles.includes(s) ? STYLE_COLORS[s] : "#94a3b8",
                              fontSize: 13, fontWeight: 600, cursor: "pointer", transition: "all 0.15s"
                            }}>{s}</button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 10 }}>AI 도구 (복수 선택)</label>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                          {TOOL_OPTIONS.map(t => (
                            <button key={t} onClick={() => toggleTool(t)} style={{
                              padding: "6px 14px", borderRadius: 20, border: "2px solid",
                              borderColor: selectedTools.includes(t) ? TOOL_COLORS[t] : "rgba(255,255,255,0.1)",
                              background: selectedTools.includes(t) ? TOOL_COLORS[t] + "33" : "transparent",
                              color: selectedTools.includes(t) ? TOOL_COLORS[t] : "#94a3b8",
                              fontSize: 13, fontWeight: 600, cursor: "pointer", transition: "all 0.15s"
                            }}>{t}</button>
                          ))}
                        </div>
                      </div>

                      {images.length > 0 && (
                        <div>
                          <label style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 10 }}>
                            참고 이미지 ({images.length}장)
                          </label>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                            {images.map((img, idx) => (
                              <img key={idx} src={img.preview} alt={img.name}
                                style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)" }} />
                            ))}
                          </div>
                        </div>
                      )}

                      <div style={{
                        background: "rgba(129,140,248,0.08)", border: "1px solid rgba(129,140,248,0.2)",
                        borderRadius: 12, padding: 16
                      }}>
                        <p style={{ margin: "0 0 8px", fontSize: 12, color: "#818cf8", fontWeight: 700 }}>📋 저장 미리보기</p>
                        <p style={{ margin: "4px 0", fontSize: 13, color: "#cbd5e1" }}><span style={{ color: "#94a3b8" }}>제목:</span> {title || prompt.substring(0, 40) + "..."}</p>
                        <p style={{ margin: "4px 0", fontSize: 13, color: "#cbd5e1" }}><span style={{ color: "#94a3b8" }}>유형:</span> {selectedType || "미선택"}</p>
                        <p style={{ margin: "4px 0", fontSize: 13, color: "#cbd5e1" }}><span style={{ color: "#94a3b8" }}>스타일:</span> {selectedStyles.join(", ") || "미선택"}</p>
                        <p style={{ margin: "4px 0", fontSize: 13, color: "#cbd5e1" }}><span style={{ color: "#94a3b8" }}>도구:</span> {selectedTools.join(", ") || "미선택"}</p>
                        {images.length > 0 && (
                          <p style={{ margin: "4px 0", fontSize: 13, color: "#fbbf24" }}>
                            <span style={{ color: "#94a3b8" }}>이미지:</span> {images.length}장 (노션 페이지에서 직접 추가 필요)
                          </p>
                        )}
                      </div>

                      <button onClick={handleSave} disabled={status === "saving"}
                        style={{
                          width: "100%", padding: "14px", borderRadius: 12, border: "none", cursor: "pointer",
                          background: "linear-gradient(135deg, #10b981, #059669)",
                          color: "#fff", fontSize: 15, fontWeight: 700,
                          opacity: status === "saving" ? 0.7 : 1, transition: "all 0.2s"
                        }}>
                        {status === "saving" ? "💾 저장 중..." : "✅ 노션 DB에 저장하기"}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <p style={{ textAlign: "center", fontSize: 12, color: "#334155", marginTop: 20 }}>
          🎨 이미지 프롬프트 모음 DB · Notion 자동 저장
        </p>
      </div>
    </div>
  );
}
