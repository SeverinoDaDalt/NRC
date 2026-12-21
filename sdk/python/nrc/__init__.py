"""NRC bot contract. Rules remain authoritative in the versioned engine."""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, Mapping

@dataclass(frozen=True)
class Attack:
    origin: str | None = None
    destination: str | None = None
    promotion: str | None = None
    skip: bool = False

    def wire(self):
        if self.skip:
            return {"pass": True}
        result = {"from": self.origin, "to": self.destination}
        if self.promotion:
            result["promotion"] = self.promotion
        return result

@dataclass(frozen=True)
class Guard:
    defender: str
    target: str

    def wire(self):
        return {"from": self.defender, "to": self.target}

@dataclass(frozen=True)
class TurnPlan:
    attack: Attack | Mapping[str, Any]
    defense: Guard | Mapping[str, Any] | None = None

    def wire(self):
        return {"attack": to_wire(self.attack), "defense": to_wire(self.defense)}

def to_wire(value):
    if value is None:
        return None
    return value.wire() if hasattr(value, "wire") else dict(value)

class BotBase(ABC):
    """No algorithm or model format is prescribed. Instances run in a worker."""

class NoDefenseBot(BotBase):
    @abstractmethod
    def move(self, observation: Mapping[str, Any]) -> Attack:
        """Return one attack from the public observation."""

class DefenseBot(BotBase):
    @abstractmethod
    def move(self, observation: Mapping[str, Any]) -> TurnPlan:
        """Return attack and optional guard on its expected resulting board."""

__all__ = ["Attack", "Guard", "TurnPlan", "BotBase", "NoDefenseBot", "DefenseBot"]
