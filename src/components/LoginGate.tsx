import { useState } from "react";

const INITIAL_PASSWORD = "9988";

interface Props {
  onUnlock: () => void;
}

export default function LoginGate({ onUnlock }: Props) {
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);

  const handleSubmit = () => {
    if (input === INITIAL_PASSWORD) {
      onUnlock();
    } else {
      setError(true);
      setInput("");
    }
  };

  return (
    <div className="login-overlay">
      <div className="login-box">
        <h2>文件管理器</h2>
        <p style={{ color: "#888", fontSize: 13, marginBottom: 20 }}>
          请输入密码以继续
        </p>
        <input
          type="password"
          className="login-input"
          placeholder="密码"
          value={input}
          onChange={(e) => { setInput(e.target.value); setError(false); }}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          autoFocus
        />
        {error && <p className="login-error">密码错误，请重试</p>}
        <button className="btn btn-primary login-btn" onClick={handleSubmit}>
          解锁
        </button>
      </div>
    </div>
  );
}
