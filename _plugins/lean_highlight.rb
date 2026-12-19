# frozen_string_literal: true

require "rouge"

module Rouge
  module Lexers
    class Lean
      # Extend Rouge's Lean 3 rules with notation used in the Lean 4 posts.
      prepend :root do
        rule /(?:apply|exact|simp)\?/, Name
        rule /\?[_\p{L}][\p{L}\p{N}_'!?]*/, Name::Variable
        rule /[←∈^]/, Operator
        rule /·/, Punctuation
        rule /[ℚℝ]/, Keyword::Type
        rule /[₀-₉]+/, Name
      end
    end
  end
end
