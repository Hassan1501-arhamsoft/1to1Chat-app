import { useState } from "react";
import { Search, X } from "lucide-react";
import "../styles/SearchBar.css";

function SearchBar({ onSearch }) {
  const [query, setQuery] = useState("");

  const handleChange = (e) => {
    const value = e.target.value;
    setQuery(value);
    onSearch(value);
  };

  const handleClear = () => {
    setQuery("");
    onSearch("");
  };

  return (
    <div className="search-bar">
      <Search className="search-bar-icon" size={16} aria-hidden="true" />
      <input
        type="text"
        value={query}
        placeholder="Search conversations..."
        onChange={handleChange}
        aria-label="Search conversations"
      />
      {query && (
        <button
          type="button"
          className="search-clear-btn"
          onClick={handleClear}
          aria-label="Clear search"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

export default SearchBar;
