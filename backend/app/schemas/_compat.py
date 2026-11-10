"""
BRIDGE DI COMPATIBILITÀ PYDANTIC (`backend/app/schemas/_compat.py`)
-------------------------------------------------------------------
Usa `pydantic` v2 nativo quando installato nell'ambiente virtuale.
Se lo script viene lanciato con un interprete Python di sistema privo di `pydantic`,
fornisce un `BaseModel` e `Field` compatibili (`model_dump`, `model_dump_json`,
`model_validate`) così che la pipeline NLP/LLM funzioni sempre senza errori.
"""
from __future__ import annotations

import json
from typing import Any, Callable, TypeVar, get_type_hints

T = TypeVar("T", bound="BaseModel")

def _strip_none_recursive(obj: Any) -> Any:
    """Rimuove ricorsivamente tutte le chiavi con valore `None` (`null` in JSON) per compatibilità con Zod `.optional()`."""
    if isinstance(obj, dict):
        return {k: _strip_none_recursive(v) for k, v in obj.items() if v is not None}
    if isinstance(obj, list):
        return [_strip_none_recursive(item) for item in obj]
    return obj


try:
    from pydantic import BaseModel as _PydanticBaseModel, Field  # type: ignore

    HAS_PYDANTIC = True

    class BaseModel(_PydanticBaseModel):  # type: ignore
        """Estende Pydantic BaseModel impostando `exclude_none=True` di default per compatibilità Zod."""

        def model_dump(self, *args: Any, **kwargs: Any) -> dict[str, Any]:
            kwargs.setdefault("exclude_none", True)
            return _strip_none_recursive(super().model_dump(*args, **kwargs))

        def model_dump_json(self, *args: Any, **kwargs: Any) -> str:
            kwargs.setdefault("exclude_none", True)
            indent = kwargs.get("indent")
            return json.dumps(self.model_dump(exclude_none=True), ensure_ascii=False, indent=indent)

except ImportError:
    HAS_PYDANTIC = False

    class _FieldInfo:
        def __init__(
            self,
            default: Any = ...,
            default_factory: Callable[[], Any] | None = None,
            description: str | None = None,
            **kwargs: Any,
        ) -> None:
            self.default = default
            self.default_factory = default_factory
            self.description = description
            self.extra = kwargs

    def Field(  # type: ignore
        default: Any = ...,
        *,
        default_factory: Callable[[], Any] | None = None,
        description: str | None = None,
        **kwargs: Any,
    ) -> Any:
        return _FieldInfo(default=default, default_factory=default_factory, description=description, **kwargs)

    class BaseModel:  # type: ignore
        """Fallback leggero compatibile con l'API Pydantic v2."""

        def __init__(self, **data: Any) -> None:
            cls = self.__class__
            annotations = {}
            for base in reversed(cls.__mro__):
                if hasattr(base, "__annotations__"):
                    annotations.update(base.__annotations__)

            for name in annotations:
                if name in data:
                    val = data[name]
                elif hasattr(cls, name):
                    attr = getattr(cls, name)
                    if isinstance(attr, _FieldInfo):
                        if attr.default_factory is not None:
                            val = attr.default_factory()
                        elif attr.default is not ...:
                            val = attr.default
                        else:
                            val = None
                    else:
                        val = attr
                else:
                    val = None
                setattr(self, name, val)

            for k, v in data.items():
                if not hasattr(self, k):
                    setattr(self, k, v)

        def model_dump(self, exclude_none: bool = True, **kwargs: Any) -> dict[str, Any]:
            result: dict[str, Any] = {}
            for k, v in self.__dict__.items():
                if k.startswith("_"):
                    continue
                if exclude_none and v is None:
                    continue
                result[k] = self._serialize_value(v, exclude_none=exclude_none)
            return _strip_none_recursive(result) if exclude_none else result

        @classmethod
        def _serialize_value(cls, val: Any, exclude_none: bool = True) -> Any:
            if hasattr(val, "model_dump"):
                return val.model_dump(exclude_none=exclude_none)
            if isinstance(val, list):
                return [cls._serialize_value(item, exclude_none=exclude_none) for item in val]
            if isinstance(val, dict):
                return {
                    k: cls._serialize_value(v, exclude_none=exclude_none)
                    for k, v in val.items()
                    if not (exclude_none and v is None)
                }
            return val

        def model_dump_json(self, indent: int | None = None, exclude_none: bool = True) -> str:
            return json.dumps(self.model_dump(exclude_none=exclude_none), ensure_ascii=False, indent=indent)

        @classmethod
        def model_validate(cls: type[T], obj: Any) -> T:
            if isinstance(obj, cls):
                return obj
            if isinstance(obj, dict):
                return cls(**_strip_none_recursive(obj))
            raise ValueError(f"Impossibile validare {type(obj)} come {cls.__name__}")
